import type {
  McpServerHeader,
  McpServerOAuth,
  McpServerStatus,
  McpServerTool,
} from '@tamery/shared/ai/mcp-servers'
import * as d from 'drizzle-orm/pg-core'

import { baseTable } from '../base-table'
import { encryptedJson, encryptedText } from '../utils'
import { users } from './auth'

export const mcpServers = d.snakeCase.table(
  'mcp_servers',
  {
    ...baseTable,
    enabled: d.boolean().default(true).notNull(),
    headers: encryptedJson().$type<McpServerHeader[]>().notNull(),
    name: encryptedText().notNull(),
    oauth: encryptedJson().$type<McpServerOAuth>(),
    status: d.text().$type<McpServerStatus>(),
    tools: encryptedJson().$type<McpServerTool[]>(),
    toolsListedAt: d.timestamp({ withTimezone: true }),
    url: encryptedText().notNull(),
    userId: d
      .uuid()
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (t) => [d.index().on(t.userId)]
)
