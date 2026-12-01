import { sql } from 'drizzle-orm'
import * as d from 'drizzle-orm/pg-core'
import {
  createInsertSchema,
  createSelectSchema,
  createUpdateSchema,
} from 'drizzle-orm/zod'
import { z } from 'zod'

import { baseTable } from '../base-table'
import { encryptedText } from '../utils'
import { users } from './auth'
import { connectionsResources } from './connections'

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

const schemaNotesColumns = { note: () => z.string() }

export const schemaNotesSelectSchema = createSelectSchema(
  schemaNotes,
  schemaNotesColumns
)
export const schemaNotesInsertSchema = createInsertSchema(
  schemaNotes,
  schemaNotesColumns
)
export const schemaNotesUpdateSchema = createUpdateSchema(
  schemaNotes,
  schemaNotesColumns
)
