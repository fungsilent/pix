import {
    images,
    isUUID,
    taskImages,
    tasks,
    toUUID,
} from '@pix/db'
import { and, asc, count, desc, eq, inArray, isNull, like, lt, notExists, notInArray, or } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'

import { resolveSeed } from '#/lib/comfy/comfy.prompt'
import { readImageMeta } from '#/lib/image/image.meta'
import { done, fail } from '#/lib/service-result'
import { imageCleanup } from '#/module/image/image.cleanup'
import { toImageResource } from '#/module/image/image.model'
import { withImageMutation } from '#/module/image/image.mutation'
import { imageService } from '#/module/image/image.service'
import { projectService } from '#/module/project/project.service'
import { taskImageService } from '#/module/task/task.image.service'
import { castTaskModel } from '#/module/task/task.model'
import { toWorkflowFields } from '#/module/workflow/workflow.model'
import { workflowService } from '#/module/workflow/workflow.service'

import type { Database, TaskSelect, UUID } from '@pix/db'
import type { Event, GeneratorField, ImageApi, Task, TaskApi } from '@pix/shared'
import type { ComfyClient } from '#/lib/comfy/comfy.client'
import type { GenerateConfig } from '#/lib/comfy/comfy.prompt'
import type { TaskImageModel, TaskModel } from '#/module/task/task.model'
import type { WorkflowModel } from '#/module/workflow/workflow.model'

type TaskCursor = { createdAt: number, id: UUID }

type TaskPatch = Partial<Pick<TaskModel,
    | 'name'
    | 'status'
    | 'pin'
    | 'discard'
    | 'comfyPromptId'
    | 'errorCode'
    | 'errorMessage'
>>

type TaskUpdateOptions = {
    matchStatuses?: Task.TaskStatus[]
}

type TaskUpdateTarget =
    | ({ taskIds: readonly UUID[] } & TaskUpdateOptions)
    | { taskIds?: never, matchStatuses: Task.TaskStatus[] }

type FoundTask<HasWorkflow extends boolean, HasImages extends boolean> = {
    task: TaskModel
    workflow: HasWorkflow extends true ? WorkflowModel : never
    images: HasImages extends true ? TaskImageModel[] : never
}

type FindTaskOptions<HasWorkflow extends boolean = false, HasImages extends boolean = false> = {
    includeWorkflow?: HasWorkflow
    includeImage?: HasImages
}

type TaskImageInput = {
    metadata: NonNullable<ReturnType<typeof readImageMeta>>
} & (
    | { imageId: UUID }
    | { bytes: Uint8Array }
)

export const taskService = {
    // MARK: CRUD
    async findTask<HasWorkflow extends boolean = false, HasImages extends boolean = false>(
        database: Database,
        taskId: UUID,
        options?: FindTaskOptions<HasWorkflow, HasImages>,
    ): Promise<FoundTask<HasWorkflow, HasImages> | undefined> {
        const [item] = await taskService.findTasks(database, [taskId], options)
        return item
    },

    async findTasks<HasWorkflow extends boolean = false, HasImages extends boolean = false>(
        database: Database,
        taskIds: readonly UUID[],
        options?: FindTaskOptions<HasWorkflow, HasImages>,
    ): Promise<FoundTask<HasWorkflow, HasImages>[]> {
        if (!taskIds.length) {
            return []
        }

        const taskRows = await database
            .select()
            .from(tasks)
            .where(inArray(tasks.id, taskIds))

        const workflowsById = new Map<UUID, WorkflowModel>()
        if (options?.includeWorkflow) {
            const workflowRows = await workflowService.findWorkflows(
                database,
                taskRows.map(row => row.workflowId),
            )
            for (const workflow of workflowRows) {
                workflowsById.set(workflow.id, workflow)
            }
        }

        const foundTaskRows = options?.includeWorkflow
            ? taskRows.filter(row => workflowsById.has(row.workflowId))
            : taskRows
        const tasksById = new Map(foundTaskRows.map(row => [row.id, row]))

        const imagesByTaskId = new Map<UUID, TaskImageModel[]>()
        if (options?.includeImage && foundTaskRows.length > 0) {
            const imageRows = await database
                .select({ relation: taskImages, image: images })
                .from(taskImages)
                .innerJoin(images, eq(images.id, taskImages.imageId))
                .where(inArray(taskImages.taskId, foundTaskRows.map(row => row.id)))
                .orderBy(
                    asc(taskImages.taskId),
                    asc(taskImages.type),
                    asc(taskImages.sortIndex),
                )

            for (const row of imageRows) {
                const relations = imagesByTaskId.get(row.relation.taskId) ?? []
                relations.push({ ...row.relation, image: row.image })
                imagesByTaskId.set(row.relation.taskId, relations)
            }
        }

        return taskIds.flatMap(taskId => {
            const taskRow = tasksById.get(taskId)
            if (!taskRow) {
                return []
            }

            const workflow = workflowsById.get(taskRow.workflowId)
            const relatedImages = imagesByTaskId.get(taskRow.id) ?? []

            return {
                task: castTaskModel(taskRow),
                workflow: workflow as HasWorkflow extends true ? WorkflowModel : never,
                images: (options?.includeImage ? relatedImages : undefined) as HasImages extends true
                    ? TaskImageModel[]
                    : never,
            }
        })
    },

    async getTaskResponse(
        database: Database,
        taskId: UUID,
    ): Promise<TaskApi.GetTaskResponse | undefined> {
        const item = await taskService.findTask(database, taskId, {
            includeWorkflow: true,
            includeImage: true,
        })

        if (!item) {
            return undefined
        }

        const referenceImage = item.images.find(relation => relation.type === 'input')
        const mask = item.images.find(relation => relation.type === 'mask')
        const referenceOrigin = referenceImage
            ? await imageService.findOrigin(database, referenceImage.imageId, taskId)
            : undefined
        const { workflowRevision } = item.task
        const taskRevision = workflowRevision === item.workflow.revision
            ? item.workflow
            : await workflowService.findRevision(database, item.workflow.id, workflowRevision)

        if (!taskRevision) throw new Error(`Workflow revision ${workflowRevision} of task ${item.task.id} is missing.`)

        return {
            id: item.task.id,
            name: item.task.name,
            status: item.task.status,
            projectId: item.task.projectId,
            errorCode: item.task.errorCode,
            errorMessage: item.task.errorMessage,
            pin: item.task.pin,
            discard: item.task.discard,
            createdAt: item.task.createdAt.toISOString(),
            workflowId: item.task.workflowId,
            workflow: item.workflow.name,
            workflowRevision: item.task.workflowRevision,
            currentWorkflowRevision: item.workflow.revision,
            workflowFields: toWorkflowFields(taskRevision.configSchema),
            config: item.task.config.config,
            lora: item.task.config.lora,
            prompt: item.task.config.prompt,
            images: toOutputResources(item.images),
            referenceImage: referenceImage
                ? {
                    origin: referenceOrigin ?? null,
                    image: toImageResource(referenceImage.image),
                    mask: mask ? toImageResource(mask.image) : null,
                }
                : null,
        }
    },

    async updateTask(
        database: Pick<Database, '$count' | 'update'>,
        task: Pick<TaskModel, 'id'> & TaskPatch,
        options?: TaskUpdateOptions,
    ): Promise<TaskSelect | undefined> {
        const { id, ...patch } = task
        const updated = await taskService.updateTasks(
            database,
            {
                taskIds: [id],
                ...(options?.matchStatuses !== undefined
                    ? { matchStatuses: options.matchStatuses }
                    : {}),
            },
            patch,
        )
        return updated[0]
    },

    async updateTasks(
        database: Pick<Database, '$count' | 'update'>,
        target: TaskUpdateTarget,
        patch: TaskPatch,
    ): Promise<TaskSelect[]> {
        if (target.taskIds !== undefined && !target.taskIds.length) {
            return []
        }

        const targetCondition = target.taskIds === undefined
            ? inArray(tasks.status, target.matchStatuses)
            : and(
                inArray(tasks.id, target.taskIds),
                target.matchStatuses !== undefined
                    ? inArray(tasks.status, target.matchStatuses)
                    : undefined,
            )
        const condition = target.taskIds === undefined
            ? targetCondition
            : and(
                targetCondition,
                eq(
                    database.$count(tasks, targetCondition),
                    target.taskIds.length,
                ),
            )
        const updated = await database
            .update(tasks)
            .set({
                ...patch,
                updatedAt: Date.now(),
            })
            .where(condition)
            .returning()

        if (target.taskIds === undefined) {
            return updated
        }

        const updatedById = new Map(updated.map(row => [row.id, row]))

        return target.taskIds.flatMap(taskId => {
            const task = updatedById.get(taskId)
            return task ? [task] : []
        })
    },

    // MARK: Service
    async failInterruptedTasks(database: Database): Promise<UUID[]> {
        const rows = await taskService.updateTasks(
            database,
            {
                matchStatuses: ['queued', 'running'],
            },
            {
                status: 'failed',
                errorCode: 'SERVER_RESTARTED',
                errorMessage: 'Generation was interrupted before the server restarted.',
            },
        )

        return rows.map(row => row.id)
    },

    async create(database: Database, request: TaskApi.CreateTaskRequest) {
        const { payload } = request
        const workflowId = toUUID(payload.workflowId, 'workflowId')
        const current = await workflowService.findWorkflow(database, workflowId)

        if (!current) return fail('WORKFLOW_NOT_FOUND')

        if (current.archivedAt !== null) return fail('WORKFLOW_ARCHIVED')

        /* 指定舊版時換成該版內容，其餘身分欄位不變 */
        const revision = payload.workflowRevision ?? current.revision
        const content = revision === current.revision
            ? current
            : await workflowService.findRevision(database, workflowId, revision)

        if (!content) return fail('WORKFLOW_REVISION_NOT_FOUND')

        const workflow = { ...current, revision, graph: content.graph, configSchema: content.configSchema }

        const projectId = payload.projectId === null ? null : toUUID(payload.projectId, 'projectId')

        return withImageMutation(async () => {
            const validatedImages = await resolveTaskImageInputs(database, request, workflow.configSchema)
            if (!validatedImages.ok) return validatedImages

            const { reference, mask } = validatedImages.data
            const used = <T>(field: GeneratorField, value: T): T | null => workflow.configSchema[field] ? value : null
            const generateConfig: GenerateConfig = {
                config: {
                    seed: workflow.configSchema.seed ? resolveSeed(payload.config.seed) : null,
                    steps: used('steps', payload.config.steps),
                    cfg: used('cfg', payload.config.cfg),
                    width: used('width', payload.config.width),
                    height: used('height', payload.config.height),
                    batch: used('batchSize', payload.config.batch),
                    sampler: used('samplerName', payload.config.sampler),
                    denoise: used('denoise', reference ? payload.config.denoise : 1),
                },
                lora: used('loraData', payload.lora),
                prompt: {
                    positive: used('positivePrompt', payload.prompt.positive),
                    negative: used('negativePrompt', payload.prompt.negative),
                },
            }

            const inputs = [
                { type: 'input', image: reference },
                { type: 'mask', image: mask },
            ] as const
            const references: { type: 'input' | 'mask', imageId: UUID }[] = []
            const ingestedImageIds: UUID[] = []
            let referencesCommitted = false

            try {
                for (const { type, image } of inputs) {
                    if (!image) continue

                    if ('imageId' in image) {
                        references.push({ type, imageId: image.imageId })
                        continue
                    }

                    const ingested = await imageService.ingest(database, image.bytes)
                    if (!ingested.ok) {
                        return fail(type === 'mask' && ingested.error !== 'IMAGE_STORE_FAILED'
                            ? 'MASK_IMAGE_UNSUPPORTED_TYPE'
                            : ingested.error)
                    }

                    const imageId = ingested.data.image.id
                    references.push({ type, imageId })
                    if (ingested.data.created) {
                        ingestedImageIds.push(imageId)
                    }
                }

                const createdAt = Date.now()
                const createdTask = await database.transaction(async transaction => {
                    // 與寫入同一個 transaction，避免 Project 在檢查後被刪
                    if (projectId && !await projectService.exists(transaction, projectId)) return undefined

                    const [inserted] = await transaction
                        .insert(tasks)
                        .values({
                            name: payload.name || null,
                            status: 'queued',
                            projectId,
                            workflowId: workflow.id,
                            workflowRevision: workflow.revision,
                            config: generateConfig,
                            createdAt,
                            updatedAt: createdAt,
                        })
                        .returning()

                    if (!inserted) {
                        throw new Error('Task insert returned no row.')
                    }

                    if (projectId) await projectService.touch(transaction, projectId, createdAt)

                    for (const reference of references) {
                        await taskImageService.addReference(transaction, {
                            ...reference,
                            taskId: inserted.id,
                            sortIndex: 0,
                        })
                    }

                    return inserted
                })
                if (!createdTask) return fail('PROJECT_NOT_FOUND')
                referencesCommitted = true

                return done({
                    task: castTaskModel(createdTask),
                    workflow,
                })
            }
            catch (error) {
                console.error('Task create failed.', error)
                return fail('CREATE_TASK_FAIL')
            }
            finally {
                if (!referencesCommitted && ingestedImageIds.length > 0) {
                    await imageCleanup.removeUnreferenced(database, ingestedImageIds)
                }
            }
        })
    },

    async setFlags(
        database: Database,
        request: TaskApi.UpdateTaskFlagsRequest,
    ) {
        const taskIds = request.taskIds.map(taskId => toUUID(taskId, 'taskId'))
        const flags = request.flag === 'pin'
            ? { pin: true, discard: false }
            : request.flag === 'discard'
                ? { pin: false, discard: true }
                : { pin: false, discard: false }
        const updated = await taskService.updateTasks(database, { taskIds }, flags)

        if (updated.length !== taskIds.length) {
            return fail('TASK_NOT_FOUND')
        }

        return done({
            tasks: updated.map(task => ({
                id: task.id,
                pin: task.pin,
                discard: task.discard,
            })),
        })
    },

    async moveToProject(database: Database, request: TaskApi.MoveTasksRequest) {
        const taskIds = request.taskIds.map(taskId => toUUID(taskId, 'taskId'))
        const projectId = request.projectId === null ? null : toUUID(request.projectId, 'projectId')

        return database.transaction(async transaction => {
            if (projectId && !await projectService.exists(transaction, projectId)) return fail('PROJECT_NOT_FOUND')

            /* 先確認全部存在再寫，全部成功或全部不動 */
            const found = await transaction.$count(tasks, inArray(tasks.id, taskIds))
            if (found !== taskIds.length) return fail('TASK_NOT_FOUND')

            const now = Date.now()
            await transaction.update(tasks).set({ projectId, updatedAt: now }).where(inArray(tasks.id, taskIds))
            if (projectId) await projectService.touch(transaction, projectId, now)

            return done({ taskIds, projectId })
        })
    },

    async removeTask(database: Database, taskId: UUID) {
        const result = await taskService.removeTasks(
            database,
            { scope: 'selected', taskIds: [taskId] },
            { allowActive: true },
        )

        return result.ok
            ? done({ id: taskId })
            : fail(result.error)
    },

    async removeTasks(
        database: Database,
        request: TaskApi.DeleteTasksRequest,
        options?: { allowActive?: boolean },
    ) {
        const allowActive = options?.allowActive ?? false

        return withImageMutation(async () => {
            let removed: { ids: UUID[], imageIds: UUID[] }

            if (request.scope === 'selected') {
                const taskIds = request.taskIds.map(taskId => toUUID(taskId, 'taskId'))
                const guardedTasks = alias(tasks, 'guardedTasks')
                const targetsQuery = database
                    .select({ id: tasks.id, status: tasks.status })
                    .from(tasks)
                    .where(inArray(tasks.id, taskIds))
                const relatedQuery = database
                    .selectDistinct({ imageId: taskImages.imageId })
                    .from(taskImages)
                    .where(inArray(taskImages.taskId, taskIds))

                /* 驗證查詢與帶 guard 的刪除必須留在同一個 batch，才能維持全有全無。 */
                const allTargetsExist = eq(
                    database.$count(tasks, inArray(tasks.id, taskIds)),
                    taskIds.length,
                )
                const noActiveTargets = notExists(
                    database
                        .select({ id: guardedTasks.id })
                        .from(guardedTasks)
                        .where(and(
                            inArray(guardedTasks.id, taskIds),
                            inArray(guardedTasks.status, ['queued', 'running']),
                        )),
                )
                const deleteCondition = allowActive
                    ? and(inArray(tasks.id, taskIds), allTargetsExist)
                    : and(inArray(tasks.id, taskIds), allTargetsExist, noActiveTargets)
                const deleteQuery = database
                    .delete(tasks)
                    .where(deleteCondition)

                const [targets, related, deleted] = await database.batch([
                    targetsQuery,
                    relatedQuery,
                    deleteQuery,
                    workflowService.pruneRevisions(database),
                ] as const)

                if (targets.length !== taskIds.length) {
                    return fail('TASK_NOT_FOUND')
                }

                if (!allowActive && targets.some(target => (
                    target.status === 'queued' || target.status === 'running'
                ))) {
                    return fail('TASK_ACTIVE')
                }

                if (deleted.rowsAffected !== taskIds.length) {
                    throw new Error('Task delete count changed during batch.')
                }

                removed = {
                    ids: taskIds,
                    imageIds: related.map(relation => relation.imageId),
                }
            }
            else {
                const discardCondition = and(
                    eq(tasks.discard, true),
                    notInArray(tasks.status, ['queued', 'running']),
                    request.project === 'unsorted'
                        ? isNull(tasks.projectId)
                        : request.project
                            ? eq(tasks.projectId, toUUID(request.project, 'project'))
                            : undefined,
                )
                const targetsQuery = database
                    .select({ id: tasks.id })
                    .from(tasks)
                    .where(discardCondition)
                const relatedQuery = database
                    .selectDistinct({ imageId: taskImages.imageId })
                    .from(taskImages)
                    .innerJoin(tasks, eq(tasks.id, taskImages.taskId))
                    .where(discardCondition)
                const deleteQuery = database
                    .delete(tasks)
                    .where(discardCondition)

                const [targets, related, deleted] = await database.batch([
                    targetsQuery,
                    relatedQuery,
                    deleteQuery,
                    workflowService.pruneRevisions(database),
                ] as const)

                if (deleted.rowsAffected !== targets.length) {
                    throw new Error('Discard task delete count changed during batch.')
                }

                removed = {
                    ids: targets.map(task => task.id),
                    imageIds: related.map(relation => relation.imageId),
                }
            }

            const deletedImages = await imageCleanup.removeUnreferenced(
                database,
                removed.imageIds,
            )

            return done({
                ids: removed.ids,
                deletedImageCount: deletedImages.length,
            })
        })
    },

    async getTasks(
        database: Database,
        query: TaskApi.GetTasksQuery,
    ) {
        const cursor = query.cursor === undefined
            ? undefined
            : decodeCursor(query.cursor)
        if (query.cursor !== undefined && !cursor) {
            return fail('INVALID_TASK_CURSOR')
        }

        const search = query.search?.trim()
        const outputRelations = alias(taskImages, 'outputRelations')
        const outputImages = alias(images, 'outputImages')
        const outputCount = database
            .select({ count: count().as('count') })
            .from(outputRelations)
            .where(and(
                eq(outputRelations.taskId, tasks.id),
                eq(outputRelations.type, 'output'),
            ))
            .as('outputCount')
        const thumbnailImageId = database
            .select({ id: outputImages.id })
            .from(outputRelations)
            .innerJoin(outputImages, eq(outputImages.id, outputRelations.imageId))
            .where(and(
                eq(outputRelations.taskId, tasks.id),
                eq(outputRelations.type, 'output'),
            ))
            .orderBy(asc(outputRelations.sortIndex), asc(outputRelations.id))
            .limit(1)
            .as('thumbnailImageId')
        const rows = await database
            .select({
                id: tasks.id,
                name: tasks.name,
                status: tasks.status,
                projectId: tasks.projectId,
                pin: tasks.pin,
                discard: tasks.discard,
                createdAt: tasks.createdAt,
                outputCount,
                thumbnailImageId,
            })
            .from(tasks)
            .where(and(
                query.project === 'unsorted'
                    ? isNull(tasks.projectId)
                    : query.project
                        ? eq(tasks.projectId, toUUID(query.project, 'project'))
                        : undefined,
                query.taskFlags
                    ? or(
                        query.taskFlags.includes('unflag')
                            ? and(eq(tasks.pin, false), eq(tasks.discard, false))
                            : undefined,
                        query.taskFlags.includes('pin')
                            ? eq(tasks.pin, true)
                            : undefined,
                        query.taskFlags.includes('discard')
                            ? eq(tasks.discard, true)
                            : undefined,
                    )
                    : undefined,
                cursor
                    ? or(
                        lt(tasks.createdAt, cursor.createdAt),
                        and(
                            eq(tasks.createdAt, cursor.createdAt),
                            lt(tasks.id, cursor.id),
                        ),
                    )
                    : undefined,
                search
                    ? or(
                        like(tasks.name, `%${search}%`),
                        like(tasks.id, `%${search}%`),
                    )
                    : undefined,
            ))
            .orderBy(desc(tasks.createdAt), desc(tasks.id))
            .limit(query.limit + 1)
            .all()

        const hasMore = rows.length > query.limit
        const page = hasMore ? rows.slice(0, query.limit) : rows
        const items = page.map(row => ({
            id: row.id,
            name: row.name,
            status: row.status,
            projectId: row.projectId,
            pin: row.pin,
            discard: row.discard,
            outputCount: row.outputCount,
            createdAt: new Date(row.createdAt).toISOString(),
            ...(row.thumbnailImageId
                ? { thumbnail: `/api/image/${row.thumbnailImageId}` }
                : {}),
        }))
        const last = page.at(-1)

        return done({
            items,
            ...(hasMore && last
                ? { nextCursor: encodeCursor(last.createdAt, last.id) }
                : {}),
        })
    },

    async snapshot(
        database: Database,
        taskId: UUID,
    ) {
        const [snapshot] = await taskService.snapshotMany(database, [taskId])

        return snapshot
    },

    async snapshotMany(
        database: Database,
        taskIds: UUID[],
    ): Promise<Event.Task.Snapshot[]> {
        const items = await taskService.findTasks(database, taskIds, {
            includeImage: true,
        })

        const snapshots: Event.Task.Snapshot[] = []
        for (const item of items) {
            const outputImages = toOutputResources(item.images)
            snapshots.push({
                id: item.task.id,
                name: item.task.name,
                status: item.task.status,
                projectId: item.task.projectId,
                errorCode: item.task.errorCode,
                errorMessage: item.task.errorMessage,
                pin: item.task.pin,
                discard: item.task.discard,
                createdAt: item.task.createdAt.toISOString(),
                images: outputImages,
                outputCount: outputImages.length,
            })
        }

        return snapshots
    },

    // MARK: Option
    async samplerList(comfyClient: ComfyClient) {
        const samplers = [...new Set(await comfyClient.getSamplerNames())]
        return samplers.map(sampler => ({
            label: sampler,
            value: sampler,
        }))
    },

    async loraList(comfyClient: ComfyClient) {
        const names = [...new Set(await comfyClient.getLoraNames())]
            .sort((left, right) => left < right ? -1 : left > right ? 1 : 0)

        return names.map(name => ({
            label: name,
            value: name,
        }))
    },
}

async function resolveTaskImageInputs(
    database: Database,
    request: TaskApi.CreateTaskRequest,
    configSchema: WorkflowModel['configSchema'],
) {
    const { payload } = request
    let reference: TaskImageInput | undefined
    let mask: TaskImageInput | undefined
    const usesReference = Boolean(configSchema.referenceImagePath)
    const usesMask = usesReference && Boolean(configSchema.maskImagePath)

    // MARK: Reference image
    if (!usesReference) {
        // workflow 不吃參考圖
    }
    else if (payload.referenceImageId) {
        // img2img: task output image
        const existing = await imageService.findImage(database, toUUID(payload.referenceImageId, 'referenceImageId'))
        if (!existing) return fail('REFERENCE_IMAGE_NOT_FOUND')

        reference = { imageId: existing.id, metadata: existing }
    }
    else if (request.referenceImage) {
        // img2img: upload image
        const bytes = new Uint8Array(await request.referenceImage.arrayBuffer())
        if (!bytes.byteLength) return fail('IMAGE_EMPTY')

        const metadata = readImageMeta(bytes)
        if (!metadata) return fail('IMAGE_UNSUPPORTED_TYPE')

        reference = { bytes, metadata }
    }

    // MARK: Mask image
    if (!usesMask) {
        // workflow 不吃遮罩
    }
    else if (payload.maskImageId) {
        // existing mask image
        const existing = await imageService.findImage(database, toUUID(payload.maskImageId, 'maskImageId'))
        if (!existing) return fail('MASK_IMAGE_NOT_FOUND')

        mask = { imageId: existing.id, metadata: existing }
    }
    else if (request.maskImage) {
        // new upload mask image
        const bytes = new Uint8Array(await request.maskImage.arrayBuffer())
        if (!bytes.byteLength) return fail('MASK_IMAGE_UNSUPPORTED_TYPE')

        const metadata = readImageMeta(bytes)
        if (!metadata) return fail('MASK_IMAGE_UNSUPPORTED_TYPE')

        mask = { bytes, metadata }
    }

    if (mask) {
        const { mime, width, height } = mask.metadata
        if (mime !== 'image/png') return fail('MASK_IMAGE_UNSUPPORTED_TYPE')
        if (!reference || width !== reference.metadata.width || height !== reference.metadata.height) {
            return fail('MASK_SIZE_MISMATCH')
        }
    }

    return done({ reference, mask })
}

/* 只有 output 進畫廊；輸入圖是另一個欄位，混進來會出現在縮圖與 viewer 裡 */
function toOutputResources(relations: TaskImageModel[]): ImageApi.ImageResource[] {
    return relations
        .filter(relation => relation.type === 'output')
        .sort((left, right) => left.sortIndex - right.sortIndex)
        .map(relation => toImageResource(relation.image))
}

function isTaskCursor(value: unknown): value is TaskCursor {
    if (!value || typeof value !== 'object') return false
    const cursor = value as Record<string, unknown>
    return typeof cursor.createdAt === 'number'
        && Number.isSafeInteger(cursor.createdAt)
        && cursor.createdAt >= 0
        && typeof cursor.id === 'string'
        && isUUID(cursor.id)
}

function encodeCursor(createdAt: number, id: string): string {
    return Buffer.from(JSON.stringify({
        createdAt,
        id,
    }), 'utf8').toString('base64url')
}

function decodeCursor(value: string): TaskCursor | undefined {
    try {
        const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as unknown
        return isTaskCursor(parsed) ? parsed : undefined
    }
    catch {
        return undefined
    }
}
