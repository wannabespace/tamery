import * as d from 'drizzle-orm/pg-core'
import { createSelectSchema } from 'drizzle-orm/zod'

import { baseTable } from '../base-table'
import { users } from './auth'

export const machines = d.snakeCase.table(
  'machines',
  {
    ...baseTable,
    name: d.text().notNull(),
    seenAt: d.timestamp({ withTimezone: true }).defaultNow().notNull(),
    urls: d.text().array().notNull(),
    userId: d
      .uuid()
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (t) => [d.index().on(t.userId)]
)

export const machinesSelectSchema = createSelectSchema(machines)
