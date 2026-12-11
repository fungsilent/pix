import { task } from '@pix/shared'
import { sql } from 'drizzle-orm'
import {
    check,
    foreignKey,
    index,
    integer,
    sqliteTable,
    text,
    uniqueIndex,
} from 'drizzle-orm/sqlite-core'

import { projects } from '#/schema/project'
import { uuidCheck } from '#/schema/schema.util'
import { workflowRevisions, workflows } from '#/schema/workflow'
import { createUUID } from '#/uuid'

import type { Task } from '@pix/shared'
import type { JsonObject } from '#/schema/schema.util'
import type { UUID } from '#/uuid'

export const tasks = sqliteTable('tasks', {
    id: text('id').$type<UUID>().primaryKey().$defaultFn(createUUID),
    name: text('name'),
    status: text('status', {
        enum: task.statuses,
    }).$type<Task.TaskStatus>().notNull(),
    pin: integer('pin', { mode: 'boolean' }).notNull().default(false),
    discard: integer('discard', { mode: 'boolean' }).notNull().default(false),
    workflowId: text('workflow_id').$type<UUID>().notNull().references(() => workflows.id, {
        onDelete: 'restrict',
        onUpdate: 'cascade',
    }),
    projectId: text('project_id').$type<UUID>().references(() => projects.id, {
        onDelete: 'set null',
        onUpdate: 'cascade',
    }),
    config: text('config', { mode: 'json' }).$type<JsonObject>().notNull(),
    workflowRevision: integer('workflow_revision').notNull(),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
    comfyPromptId: text('comfy_prompt_id'),
    errorCode: text('error_code'),
    errorMessage: text('error_message'),
}, table => [
    check('tasks_id_uuid_check', uuidCheck(table.id)),
    check('tasks_workflow_id_uuid_check', uuidCheck(table.workflowId)),
    index('tasks_created_at_id_idx').on(table.createdAt, table.id),
    index('tasks_status_idx').on(table.status),
    index('tasks_project_id_idx').on(table.projectId),
    index('tasks_workflow_revision_idx').on(table.workflowId, table.workflowRevision),
    foreignKey({
        name: 'tasks_workflow_revision_fk',
        columns: [table.workflowId, table.workflowRevision],
        foreignColumns: [workflowRevisions.workflowId, workflowRevisions.revision],
    }).onDelete('restrict').onUpdate('cascade'),
    uniqueIndex('tasks_comfy_prompt_id_idx').on(table.comfyPromptId),
    check('tasks_config_json_check', sql`json_valid(${table.config})`),
    check(
        'tasks_status_check',
        sql`${table.status} in ('queued', 'running', 'done', 'failed')`,
    ),
    check(
        'tasks_flag_exclusive_check',
        sql`not (${table.pin} = 1 and ${table.discard} = 1)`,
    ),
])

export type TaskSelect = typeof tasks.$inferSelect
