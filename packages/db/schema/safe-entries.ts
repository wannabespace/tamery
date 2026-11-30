import * as d from 'drizzle-orm/pg-core'

import { baseTable } from '../base-table'
import { encryptedText } from '../utils'
import { users } from './auth'

export const safeEntries = d.snakeCase.table(
  'safe_entries',
  {
    ...baseTable,
    name: d.text().notNull(),
    userId: d
      .uuid()
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    value: encryptedText().notNull(),
  },
  (t) => [d.unique().on(t.userId, t.name)]
)
