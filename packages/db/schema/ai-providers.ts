import type {
  AgentFamily,
  AiProviderKind,
  AiProviderStatus,
} from '@tamery/shared/ai/provider'
import { sql } from 'drizzle-orm'
import * as d from 'drizzle-orm/pg-core'

import { baseTable } from '../base-table'
import { encryptedText } from '../utils'
import { users } from './auth'

export const aiProviders = d.snakeCase.table(
  'ai_providers',
  {
    ...baseTable,
    agentId: d.text(),
    baseUrl: encryptedText(),
    enabled: d.boolean().default(true).notNull(),
    family: d.text().$type<AgentFamily>(),
    key: encryptedText(),
    kind: d.text().$type<AiProviderKind>().notNull(),
    model: d.text(),
    name: encryptedText(),
    position: d.integer().notNull(),
    status: d.text().$type<AiProviderStatus>(),
    statusAt: d.timestamp({ withTimezone: true }),
    userId: d
      .uuid()
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (t) => [
    d
      .uniqueIndex('ai_providers_tamery_unique')
      .on(t.userId)
      .where(sql`${t.kind} = 'tamery'`),
    d
      .uniqueIndex('ai_providers_agent_unique')
      .on(t.userId, t.agentId)
      .where(sql`${t.kind} = 'agent'`),
  ]
)
