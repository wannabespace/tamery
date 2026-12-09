import { sql } from 'drizzle-orm'
import * as d from 'drizzle-orm/pg-core'

import { baseTable } from '../base-table'
import { encryptedText } from '../utils'
import { users } from './auth'
import { connectionsResources } from './connections'

// WARN(contract): Nothing reads it since AI memory replaced schema notes; it stays until a later migration drops it (#1172), so a rollback still finds it.
export const schemaNotes = d.snakeCase.table(
  'schema_notes',
  {
    ...baseTable,
    column: d.text(),
    connectionResourceId: d
      .uuid()
      .references(() => connectionsResources.id, { onDelete: 'cascade' })
      .notNull(),
    note: encryptedText().notNull(),
    schema: d.text(),
    table: d.text(),
    userId: d
      .uuid()
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (t) => [
    d.index().on(t.connectionResourceId),
    d.check(
      'schema_notes_column_needs_table',
      sql`${t.column} IS NULL OR ${t.table} IS NOT NULL`
    ),
  ]
)
