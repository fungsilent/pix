import { sql } from 'drizzle-orm'
import {
    check,
    integer,
    primaryKey,
    sqliteTable,
    text,
} from 'drizzle-orm/sqlite-core'

import { uuidCheck } from '#/schema/schema.util'
import { createUUID } from '#/uuid'

import type { Comfy, ConfigSchema } from '@pix/shared'
import type { UUID } from '#/uuid'

export const workflows = sqliteTable('workflows', {
    id: text('id').$type<UUID>().primaryKey().$defaultFn(createUUID),
    name: text('name').notNull(),
    revision: integer('revision').notNull().default(1),
    archivedAt: integer('archived_at'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
}, table => [
    check('workflows_id_uuid_check', uuidCheck(table.id)),
])

export const workflowRevisions = sqliteTable('workflow_revisions', {
    workflowId: text('workflow_id').$type<UUID>().notNull().references(() => workflows.id, {
        onDelete: 'cascade',
        onUpdate: 'cascade',
    }),
    revision: integer('revision').notNull(),
    graph: text('graph', { mode: 'json' }).$type<Comfy.Graph>().notNull(),
    configSchema: text('config_schema', { mode: 'json' }).$type<ConfigSchema>().notNull(),
    createdAt: integer('created_at').notNull(),
}, table => [
    primaryKey({ columns: [table.workflowId, table.revision] }),
    check('workflow_revisions_graph_json_check', sql`json_valid(${table.graph})`),
    check('workflow_revisions_config_schema_json_check', sql`json_valid(${table.configSchema})`),
])

export type WorkflowSelect = typeof workflows.$inferSelect
export type WorkflowRevisionSelect = typeof workflowRevisions.$inferSelect
