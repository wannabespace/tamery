import { env } from '@tamery/db/env'
import {
  aiKeys,
  aiMemories,
  aiProviders,
  chats,
  chatsMessages,
  chatsMessagesParts,
  connections,
  mcpServers,
  queries,
  safeEntries,
  schemaNotes,
  shares,
} from '@tamery/db/schema'

import type { EncryptedColumn } from './column-key'
import { runColumnKeyRotation } from './column-key'

export const ENCRYPTION_SECRET_COLUMNS: EncryptedColumn[] = [
  { cipher: connections.connectionString, id: connections.id },
  { cipher: queries.query, id: queries.id },
  { cipher: schemaNotes.note, id: schemaNotes.id },
  { cipher: aiKeys.key, id: aiKeys.id },
  { cipher: aiMemories.memory, id: aiMemories.id },
  { cipher: aiProviders.key, id: aiProviders.id },
  { cipher: aiProviders.baseUrl, id: aiProviders.id },
  { cipher: aiProviders.name, id: aiProviders.id },
  { cipher: chats.agent, id: chats.id },
  { cipher: chats.title, id: chats.id },
  { cipher: chats.compaction, id: chats.id },
  { cipher: chatsMessages.metadata, id: chatsMessages.id },
  { cipher: chatsMessagesParts.part, id: chatsMessagesParts.id },
  { cipher: shares.view, id: shares.id },
  { cipher: safeEntries.value, id: safeEntries.id },
  { cipher: mcpServers.headers, id: mcpServers.id },
  { cipher: mcpServers.name, id: mcpServers.id },
  { cipher: mcpServers.oauth, id: mcpServers.id },
  { cipher: mcpServers.tools, id: mcpServers.id },
  { cipher: mcpServers.url, id: mcpServers.id },
]

if (import.meta.main) {
  await runColumnKeyRotation({
    columns: ENCRYPTION_SECRET_COLUMNS,
    secretName: 'ENCRYPTION_SECRET',
    secrets: env.ENCRYPTION_SECRET,
  })
}
