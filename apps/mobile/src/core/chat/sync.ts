import type {
  ChatMessagePartRow,
  ChatMessageRow,
  ChatRow,
} from '@tamery/api-contract/chat/schemas'
import { persistedCollectionOptions } from '@tanstack/expo-db-sqlite-persistence'
import { createCollection } from '@tanstack/react-db'
import { Effect, Stream } from 'effect'

import { ApiClient } from '../api/api'
import { persistence } from '../storage/database'
import type { SyncedRow } from '../storage/sync'
import {
  PERSISTED_SCHEMA_VERSION,
  syncCollectionOptions,
} from '../storage/sync'

export type Chat = SyncedRow<typeof ChatRow>

type ChatMessage = SyncedRow<typeof ChatMessageRow>

type ChatMessagePart = SyncedRow<typeof ChatMessagePartRow>

export const createChatsCollection = (onUnauthorized: () => void) =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<Chat>({
        events: Stream.unwrap(
          ApiClient.pipe(Effect.map((api) => api.ChatEvents()))
        ),
        getKey: (item) => item.id,
        id: 'chats',
        onUnauthorized,
        sync: (rows) => Effect.andThen(ApiClient, (api) => api.SyncChats(rows)),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )

export const createChatsMessagesCollection = (onUnauthorized: () => void) =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<ChatMessage>({
        events: Stream.unwrap(
          ApiClient.pipe(Effect.map((api) => api.ChatMessageEvents()))
        ),
        getKey: (item) => item.id,
        id: 'chatsMessages',
        onUnauthorized,
        sync: (rows) =>
          Effect.andThen(ApiClient, (api) => api.SyncChatMessages(rows)),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )

export const createChatsMessagesPartsCollection = (
  onUnauthorized: () => void
) =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<ChatMessagePart>({
        events: Stream.unwrap(
          ApiClient.pipe(Effect.map((api) => api.ChatMessagePartEvents()))
        ),
        getKey: (item) => item.id,
        id: 'chatsMessagesParts',
        onUnauthorized,
        sync: (rows) =>
          Effect.andThen(ApiClient, (api) => api.SyncChatMessageParts(rows)),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )
