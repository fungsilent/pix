import { tasks, workflowRevisions, workflows } from '@pix/db'
import { comfy } from '@pix/shared'
import { and, asc, count, desc, eq, getTableColumns, inArray, isNull, notExists } from 'drizzle-orm'

import { done, fail } from '#/lib/service-result'
import { castWorkflowModel, toWorkflowFields, toWorkflowSummary } from '#/module/workflow/workflow.model'

import type { Database, UUID } from '@pix/db'
import type { Comfy, ConfigSchema, WorkflowApi } from '@pix/shared'
import type { WorkflowModel } from '#/module/workflow/workflow.model'

type RevisionPrune = ReturnType<ReturnType<Database['delete']>['where']>

export const workflowService = {
    // MARK: CRUD
    async findWorkflow(database: Database, workflowId: WorkflowModel['id']) {
        const [workflow] = await workflowService.findWorkflows(database, [workflowId])

        return workflow ?? null
    },

    async findWorkflows(database: Database, workflowIds: readonly UUID[]) {
        if (!workflowIds.length) {
            return []
        }

        const workflowRows = await selectWorkflowRows(database)
            .where(inArray(workflows.id, workflowIds))

        const workflowsById = new Map(
            workflowRows.map(workflow => [workflow.id, castWorkflowModel(workflow)]),
        )

        return workflowIds.flatMap(workflowId => {
            const workflow = workflowsById.get(workflowId)
            return workflow ? [workflow] : []
        })
    },

    async getWorkflowResponse(
        database: Database,
        workflowId: WorkflowModel['id'],
    ): Promise<WorkflowApi.GetWorkflowResponse | undefined> {
        const workflow = await workflowService.findWorkflow(database, workflowId)

        if (!workflow) {
            return undefined
        }

        return {
            ...toWorkflowSummary(workflow),
            /* Delete 對話框要靠它預告會封存還是真刪 */
            taskCount: await workflowService.countTasks(database, workflow.id),
            revisions: await workflowService.listRevisions(database, workflow.id),
            graph: workflow.graph,
            configSchema: workflow.configSchema,
        }
    },

    async listRevisions(database: Database, workflowId: WorkflowModel['id']) {
        const rows = await database
            .select({
                revision: workflowRevisions.revision,
                configSchema: workflowRevisions.configSchema,
                taskCount: count(tasks.id),
            })
            .from(workflowRevisions)
            .leftJoin(tasks, and(
                eq(tasks.workflowId, workflowRevisions.workflowId),
                eq(tasks.workflowRevision, workflowRevisions.revision),
            ))
            .where(eq(workflowRevisions.workflowId, workflowId))
            .groupBy(workflowRevisions.revision, workflowRevisions.configSchema)
            .orderBy(desc(workflowRevisions.revision))

        return rows.map(row => ({
            revision: row.revision,
            taskCount: row.taskCount,
            fields: toWorkflowFields(row.configSchema),
        }))
    },

    async findRevision(database: Database, workflowId: WorkflowModel['id'], revision: number) {
        const [row] = await database
            .select({
                revision: workflowRevisions.revision,
                graph: workflowRevisions.graph,
                configSchema: workflowRevisions.configSchema,
            })
            .from(workflowRevisions)
            .where(and(eq(workflowRevisions.workflowId, workflowId), eq(workflowRevisions.revision, revision)))

        return row ?? null
    },

    /*
     * 刪掉「不是目前版本、也沒有 task 引用」的版本。回傳未執行的 query，
     * 讓呼叫端放進自己的 transaction 或 batch。
     */
    pruneRevisions(database: Pick<Database, 'delete' | 'select'>): RevisionPrune {
        return database.delete(workflowRevisions).where(and(
            notExists(database.select({ id: workflows.id }).from(workflows).where(and(
                eq(workflows.id, workflowRevisions.workflowId),
                eq(workflows.revision, workflowRevisions.revision),
            ))),
            notExists(database.select({ id: tasks.id }).from(tasks).where(and(
                eq(tasks.workflowId, workflowRevisions.workflowId),
                eq(tasks.workflowRevision, workflowRevisions.revision),
            ))),
        ))
    },

    async list(database: Database): Promise<WorkflowApi.WorkflowSummary[]> {
        const rows = await selectWorkflowRows(database)
            .orderBy(asc(workflows.name), asc(workflows.id))

        return rows.map(row => toWorkflowSummary(castWorkflowModel(row)))
    },

    async create(
        database: Database,
        payload: Pick<WorkflowModel, 'name' | 'graph' | 'configSchema'>,
    ) {
        const checked = checkMapping(payload.graph, payload.configSchema)

        if (!checked.ok) {
            return checked
        }

        const now = Date.now()

        const created = await database.transaction(async transaction => {
            const [row] = await transaction
                .insert(workflows)
                .values({
                    name: payload.name,
                    revision: 1,
                    archivedAt: null,
                    createdAt: now,
                    updatedAt: now,
                })
                .returning()

            if (!row) {
                throw new Error('Workflow insert returned no row.')
            }

            await transaction.insert(workflowRevisions).values({
                workflowId: row.id,
                revision: 1,
                graph: checked.data,
                configSchema: payload.configSchema,
                createdAt: now,
            })

            return row
        })

        return done(castWorkflowModel({ ...created, graph: checked.data, configSchema: payload.configSchema }))
    },

    /*
     * Compare-and-swap：WHERE 帶上 revision 與 archived_at，讓「先讀再寫」之間
     * 插進來的另一次存檔不會被靜靜蓋掉。讀出來只是為了分辨要回哪一種錯誤。
     */
    async update(
        database: Database,
        workflowId: WorkflowModel['id'],
        expectedRevision: number,
        payload: Pick<WorkflowModel, 'name' | 'graph' | 'configSchema'>,
    ) {
        const checked = checkMapping(payload.graph, payload.configSchema)

        if (!checked.ok) {
            return checked
        }

        const current = await workflowService.findWorkflow(database, workflowId)

        if (!current) {
            return fail('WORKFLOW_NOT_FOUND')
        }

        if (current.archivedAt !== null) {
            return fail('WORKFLOW_ARCHIVED')
        }

        if (current.revision !== expectedRevision) {
            return fail('WORKFLOW_REVISION_CONFLICT')
        }

        const unchanged = comfy.sameWorkflowDefinition(current, { graph: checked.data, configSchema: payload.configSchema })
        const now = Date.now()

        /* 內容有變才新增一版；同一個 transaction 清掉被取代、沒有 task 引用的舊版 */
        const updated = await database.transaction(async transaction => {
            const [row] = await transaction
                .update(workflows)
                .set({
                    name: payload.name,
                    ...(unchanged ? {} : { revision: expectedRevision + 1 }),
                    updatedAt: now,
                })
                .where(and(
                    eq(workflows.id, workflowId),
                    eq(workflows.revision, expectedRevision),
                    isNull(workflows.archivedAt),
                ))
                .returning()

            if (row && !unchanged) {
                await transaction.insert(workflowRevisions).values({
                    workflowId,
                    revision: row.revision,
                    graph: checked.data,
                    configSchema: payload.configSchema,
                    createdAt: now,
                })
                await workflowService.pruneRevisions(transaction)
            }

            return row
        })

        /*
         * WHERE 沒中代表這幾行之間狀態變了，但不一定是 revision——也可能被封存或刪掉。
         * 重讀一次只為了分類錯誤；寫入已經被 CAS 拒絕，不會覆蓋別人的更新。
         */
        if (!updated) {
            const latest = await workflowService.findWorkflow(database, workflowId)

            if (!latest) {
                return fail('WORKFLOW_NOT_FOUND')
            }

            if (latest.archivedAt !== null) {
                return fail('WORKFLOW_ARCHIVED')
            }

            return fail('WORKFLOW_REVISION_CONFLICT')
        }

        return done(castWorkflowModel({ ...updated, graph: checked.data, configSchema: payload.configSchema }))
    },

    async remove(database: Database, workflowId: WorkflowModel['id']) {
        const current = await workflowService.findWorkflow(database, workflowId)

        if (!current) {
            return fail('WORKFLOW_NOT_FOUND')
        }

        return database.transaction(async transaction => {
            const taskCount = await workflowService.countTasks(transaction, workflowId)

            if (taskCount === 0) {
                const [deleted] = await transaction
                    .delete(workflows)
                    .where(eq(workflows.id, workflowId))
                    .returning()

                /* 讀完到這裡之間被別人刪掉了 */
                if (!deleted) {
                    return fail('WORKFLOW_NOT_FOUND')
                }

                return done({
                    disposition: 'deleted' as const,
                    workflow: castWorkflowModel({ ...deleted, graph: current.graph, configSchema: current.configSchema }),
                })
            }

            /* 已經封存過的再按一次不重推 archivedAt */
            if (current.archivedAt !== null) {
                return done({
                    disposition: 'archived' as const,
                    workflow: current,
                })
            }

            const now = Date.now()
            const [archived] = await transaction
                .update(workflows)
                .set({ archivedAt: now, updatedAt: now })
                .where(eq(workflows.id, workflowId))
                .returning()

            if (!archived) {
                return fail('WORKFLOW_NOT_FOUND')
            }

            return done({
                disposition: 'archived' as const,
                workflow: castWorkflowModel({ ...archived, graph: current.graph, configSchema: current.configSchema }),
            })
        })
    },

    async countTasks(
        database: Pick<Database, 'select'>,
        workflowId: WorkflowModel['id'],
    ) {
        const [row] = await database
            .select({ value: count() })
            .from(tasks)
            .where(eq(tasks.workflowId, workflowId))

        return row?.value ?? 0
    },
}

function selectWorkflowRows(database: Pick<Database, 'select'>) {
    return database
        .select({
            ...getTableColumns(workflows),
            graph: workflowRevisions.graph,
            configSchema: workflowRevisions.configSchema,
        })
        .from(workflows)
        .innerJoin(workflowRevisions, and(
            eq(workflowRevisions.workflowId, workflows.id),
            eq(workflowRevisions.revision, workflows.revision),
        ))
}

function checkMapping(graph: Comfy.Graph, configSchema: ConfigSchema) {
    const issues = comfy.validateMapping(graph, configSchema)

    if (issues.length > 0) {
        return fail('WORKFLOW_MAPPING_INVALID', issues)
    }

    return done(graph)
}
