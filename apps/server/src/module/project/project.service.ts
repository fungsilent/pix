import { projects, taskImages, tasks } from '@pix/db'
import { and, desc, eq, inArray, ne, notExists } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'

import { done, fail } from '#/lib/service-result'
import { imageCleanup } from '#/module/image/image.cleanup'
import { withImageMutation } from '#/module/image/image.mutation'
import { workflowService } from '#/module/workflow/workflow.service'

import type { Database, UUID } from '@pix/db'
import type { ProjectApi } from '@pix/shared'

const activeStatuses = ['queued', 'running'] as const

export const projectService = {
    async list(database: Database, projectId?: UUID): Promise<ProjectApi.ProjectResource[]> {
        const rows = await database
            .select({
                id: projects.id,
                name: projects.name,
                createdAt: projects.createdAt,
                lastUsedAt: projects.lastUsedAt,
                taskCount: database.$count(tasks, eq(tasks.projectId, projects.id)),
                activeTaskCount: database.$count(tasks, and(
                    eq(tasks.projectId, projects.id),
                    inArray(tasks.status, activeStatuses),
                )),
            })
            .from(projects)
            .where(projectId ? eq(projects.id, projectId) : undefined)
            .orderBy(desc(projects.lastUsedAt), desc(projects.id))
            .all()

        return rows.map(row => ({
            id: row.id,
            name: row.name,
            taskCount: row.taskCount,
            activeTaskCount: row.activeTaskCount,
            createdAt: new Date(row.createdAt).toISOString(),
            lastUsedAt: new Date(row.lastUsedAt).toISOString(),
        }))
    },

    async find(database: Database, projectId: UUID) {
        const [project] = await projectService.list(database, projectId)
        return project
    },

    async exists(database: Pick<Database, 'select'>, projectId: UUID): Promise<boolean> {
        const [row] = await database
            .select({ id: projects.id })
            .from(projects)
            .where(eq(projects.id, projectId))
        return row !== undefined
    },

    async touch(database: Pick<Database, 'update'>, projectId: UUID, at: number): Promise<void> {
        await database
            .update(projects)
            .set({ lastUsedAt: at })
            .where(eq(projects.id, projectId))
    },

    async create(database: Database, request: ProjectApi.CreateProjectRequest) {
        const nameKey = toNameKey(request.name)
        if (await nameTaken(database, nameKey)) return fail('PROJECT_NAME_TAKEN')

        const now = Date.now()
        try {
            const [inserted] = await database
                .insert(projects)
                .values({ name: request.name, nameKey, createdAt: now, lastUsedAt: now })
                .returning({ id: projects.id })
            if (!inserted) throw new Error('Project insert returned no row.')
            return done(await projectService.find(database, inserted.id))
        }
        catch (error) {
            if (isUniqueViolation(error)) return fail('PROJECT_NAME_TAKEN')
            throw error
        }
    },

    async rename(database: Database, projectId: UUID, request: ProjectApi.RenameProjectRequest) {
        const nameKey = toNameKey(request.name)
        if (await nameTaken(database, nameKey, projectId)) return fail('PROJECT_NAME_TAKEN')

        try {
            const updated = await database
                .update(projects)
                .set({ name: request.name, nameKey })
                .where(eq(projects.id, projectId))
                .returning({ id: projects.id })
            if (updated.length === 0) return fail('PROJECT_NOT_FOUND')
            return done(await projectService.find(database, projectId))
        }
        catch (error) {
            if (isUniqueViolation(error)) return fail('PROJECT_NAME_TAKEN')
            throw error
        }
    },

    async remove(database: Database, projectId: UUID, request: ProjectApi.DeleteProjectRequest) {
        if (request.tasks === 'keep') {
            /* FK 的 on delete set null 讓 task 回到 Unsorted */
            const deleted = await database.delete(projects).where(eq(projects.id, projectId))
            return deleted.rowsAffected === 0
                ? fail('PROJECT_NOT_FOUND')
                : done({ id: projectId, taskIds: [] as UUID[], deletedImageCount: 0 })
        }

        return withImageMutation(async () => {
            const inProject = eq(tasks.projectId, projectId)
            const guardedTasks = alias(tasks, 'guardedTasks')
            const noActiveTasks = notExists(
                database
                    .select({ id: guardedTasks.id })
                    .from(guardedTasks)
                    .where(and(eq(guardedTasks.projectId, projectId), inArray(guardedTasks.status, activeStatuses))),
            )

            /* 驗證與帶 guard 的刪除留在同一個 batch，全部成功或全部不動 */
            const [targets, related, , deletedProject] = await database.batch([
                database.select({ id: tasks.id, status: tasks.status }).from(tasks).where(inProject),
                database
                    .selectDistinct({ imageId: taskImages.imageId })
                    .from(taskImages)
                    .innerJoin(tasks, eq(tasks.id, taskImages.taskId))
                    .where(inProject),
                database.delete(tasks).where(and(inProject, noActiveTasks)),
                database.delete(projects).where(and(eq(projects.id, projectId), noActiveTasks)),
                workflowService.pruneRevisions(database),
            ] as const)

            if (targets.some(task => task.status === 'queued' || task.status === 'running')) return fail('TASK_ACTIVE')
            if (deletedProject.rowsAffected === 0) return fail('PROJECT_NOT_FOUND')

            const deletedImages = await imageCleanup.removeUnreferenced(
                database,
                related.map(relation => relation.imageId),
            )

            return done({
                id: projectId,
                taskIds: targets.map(task => task.id),
                deletedImageCount: deletedImages.length,
            })
        })
    },
}

function toNameKey(name: string) {
    return name.trim().toLowerCase()
}

async function nameTaken(database: Database, nameKey: string, exceptId?: UUID) {
    const [row] = await database
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.nameKey, nameKey), exceptId ? ne(projects.id, exceptId) : undefined))
    return row !== undefined
}

function isUniqueViolation(error: unknown): boolean {
    for (let current = error; current instanceof Error; current = current.cause) {
        if (current.message.includes('UNIQUE constraint failed')) return true
    }
    return false
}
