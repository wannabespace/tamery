import type {
  AppMessagePart,
  AppUIMessage,
  ChatCompaction,
} from '@tamery/ai/message'
import { persistedCollectionOptions } from '@tanstack/browser-db-sqlite-persistence'
import { createCollection } from '@tanstack/react-db'
import { Effect, Stream } from 'effect'

import { ApiClient } from '~/core/api/api'
import { persistence } from '~/core/storage/database'
import type { BaseTable } from '~/core/storage/sync'
import {
  PERSISTED_SCHEMA_VERSION,
  syncCollectionOptions,
} from '~/core/storage/sync'

export interface Chat extends BaseTable {
  compactPercent: number | null
  compaction: ChatCompaction | null
  connectionResourceId: string
  lastMessageAt: Date | null
  parentChatId: string | null
  pinnedAt: Date | null
  title: string | null
  waiting: boolean
}

interface ChatMessage extends BaseTable {
  chatId: string
  role: AppUIMessage['role']
  metadata: NonNullable<AppUIMessage['metadata']> | null
}

interface ChatMessagePart extends BaseTable {
  messageId: string
  order: number
  part: AppMessagePart
}

export const createChatsCollection = () =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<Chat>({
        events: Stream.unwrap(
          ApiClient.pipe(Effect.map((api) => api.ChatEvents()))
        ),
        getKey: (item) => item.id,
        id: 'chats',
        mutations: {
          delete: (id) =>
            Effect.andThen(ApiClient, (api) => api.RemoveChat({ id })),
          update: (id, { compactPercent, pinnedAt, title }) =>
            Effect.andThen(ApiClient, (api) =>
              api.UpdateChat({ compactPercent, id, pinnedAt, title })
            ),
        },
        sync: (rows) => Effect.andThen(ApiClient, (api) => api.SyncChats(rows)),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )

export const createChatsMessagesCollection = () =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<ChatMessage>({
        events: Stream.unwrap(
          ApiClient.pipe(Effect.map((api) => api.ChatMessageEvents()))
        ),
        getKey: (item) => item.id,
        id: 'chatsMessages',
        sync: (rows) =>
          Effect.andThen(ApiClient, (api) => api.SyncChatMessages(rows)),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )

export const createChatsMessagesPartsCollection = () =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<ChatMessagePart>({
        events: Stream.unwrap(
          ApiClient.pipe(Effect.map((api) => api.ChatMessagePartEvents()))
        ),
        getKey: (item) => item.id,
        id: 'chatsMessagesParts',
        sync: (rows) =>
          Effect.andThen(ApiClient, (api) => api.SyncChatMessageParts(rows)),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )
