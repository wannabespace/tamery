import type { AiKeyProvider } from '@tamery/shared/ai-provider'
import * as d from 'drizzle-orm/pg-core'

import { baseTable } from '../base-table'
import { encryptedText } from '../utils'
import { users } from './auth'

// WARN(contract): Read by the previous release only, so it keeps serving during rollout and rollback; never use it. Dropped in #985.
export const aiKeys = d.snakeCase.table(
  'ai_keys',
  {
    ...baseTable,
    enabled: d.boolean().default(true).notNull(),
    key: encryptedText().notNull(),
    provider: d.text().$type<AiKeyProvider>().notNull(),
    userId: d
      .uuid()
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (t) => [d.unique().on(t.userId, t.provider)]
)
