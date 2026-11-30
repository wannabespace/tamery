import type {
  AppMessagePart,
  AppUIMessage,
  ChatAgent,
  ChatCompaction,
} from '@tamery/ai/message'
import { persistedCollectionOptions } from '@tanstack/browser-db-sqlite-persistence'
import { createCollection } from '@tanstack/react-db'

import { api, eventStream } from '~/lib/api'
import { persistence } from '~/lib/database'
import type { BaseTable } from '~/lib/sync'
import { PERSISTED_SCHEMA_VERSION, syncCollectionOptions } from '~/lib/sync'

// WARN: Rows from desktop v0.99.6 lack compaction, parentChatId and pinnedAt: keep the three optional.
export interface Chat extends BaseTable {
  agent?: ChatAgent | null
  compactAt: number | null
  compaction?: ChatCompaction | null
  connectionResourceId: string
  parentChatId?: string | null
  pinnedAt?: Date | null
  title: string | null
}

export interface ChatMessage extends BaseTable {
  chatId: string
  role: AppUIMessage['role']
  metadata: NonNullable<AppUIMessage['metadata']> | null
}

export interface ChatMessagePart extends BaseTable {
  messageId: string
  order: number
  part: AppMessagePart
}

export const createChatsCollection = () =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<Chat>({
        events: eventStream(api.chats.events()),
        getKey: (item) => item.id,
        id: 'chats',
        mutations: {
          delete: (id) => api.chats.remove({ id }),
          insert: ({ agent, connectionResourceId, id }) =>
            api.chats.create({
              agent: agent ?? undefined,
              connectionResourceId,
              id,
            }),
          update: (id, { compactAt, pinnedAt, title }) =>
            api.chats.update({ compactAt, id, pinnedAt, title }),
        },
        sync: (rows) => api.chats.sync(rows),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )

export const createChatsMessagesCollection = () =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<ChatMessage>({
        events: eventStream(api.chatsMessages.events()),
        getKey: (item) => item.id,
        id: 'chatsMessages',
        sync: (rows) => api.chatsMessages.sync(rows),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )

export const createChatsMessagesPartsCollection = () =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<ChatMessagePart>({
        events: eventStream(api.chatsMessagesParts.events()),
        getKey: (item) => item.id,
        id: 'chatsMessagesParts',
        sync: (rows) => api.chatsMessagesParts.sync(rows),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )
