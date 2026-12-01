import {
    check,
    integer,
    sqliteTable,
    text,
    uniqueIndex,
} from 'drizzle-orm/sqlite-core'

import { uuidCheck } from '#/schema/schema.util'
import { createUUID } from '#/uuid'

import type { UUID } from '#/uuid'

export const projects = sqliteTable('projects', {
    id: text('id').$type<UUID>().primaryKey().$defaultFn(createUUID),
    name: text('name').notNull(),
    nameKey: text('name_key').notNull(),
    createdAt: integer('created_at').notNull(),
    lastUsedAt: integer('last_used_at').notNull(),
}, table => [
    check('projects_id_uuid_check', uuidCheck(table.id)),
    uniqueIndex('projects_name_key_idx').on(table.nameKey),
])

export type ProjectSelect = typeof projects.$inferSelect
