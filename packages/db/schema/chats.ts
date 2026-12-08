import type {
  AppMessageMetadata,
  AppMessagePart,
  AppUIMessage,
  ChatCompaction,
} from '@tamery/ai/message'
import { defineRelationsPart } from 'drizzle-orm'
import * as d from 'drizzle-orm/pg-core'
import {
  createInsertSchema,
  createSelectSchema,
  createUpdateSchema,
} from 'drizzle-orm/zod'
import { z } from 'zod'

import { baseTable } from '../base-table'
import { encryptedJson, encryptedText } from '../utils'
import { users } from './auth'
import { connectionsResources } from './connections'

export const chats = d.snakeCase.table(
  'chats',
  {
    ...baseTable,
    connectionResourceId: d
      .uuid()
      .references(() => connectionsResources.id, { onDelete: 'cascade' })
      .notNull(),
    parentChatId: d
      .uuid()
      .references((): d.AnyPgColumn => chats.id, { onDelete: 'cascade' }),
    // WARN(contract): Read by the previous release only, so it keeps serving during rollout and rollback; never use it. Dropped in #985.
    agent: encryptedJson(),
    // WARN(contract): Read by the previous release only, so it keeps serving during rollout and rollback; never use it.
    compactAt: d.integer(),
    compactPercent: d.smallint(),
    compaction: encryptedJson().$type<ChatCompaction>(),
    lastMessageAt: d.timestamp({ withTimezone: true }),
    pinnedAt: d.timestamp({ withTimezone: true }),
    title: encryptedText('encrypted_title'),
    userId: d
      .uuid()
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    waiting: d.boolean().default(false).notNull(),
  },
  (t) => [
    d.index().on(t.userId),
    d.index().on(t.connectionResourceId),
    d.index().on(t.parentChatId),
  ]
)

const chatsColumns = {
  compaction: () => z.custom<ChatCompaction>(),
  title: () => z.string(),
}

export const chatsSelectSchema = createSelectSchema(chats, chatsColumns)
export const chatsUpdateSchema = createUpdateSchema(chats, chatsColumns)

export const chatsMessages = d.snakeCase.table(
  'chats_messages',
  {
    ...baseTable,
    chatId: d
      .uuid()
      .references(() => chats.id, { onDelete: 'cascade' })
      .notNull(),
    metadata: encryptedJson().$type<AppMessageMetadata>(),
    role: d.text().$type<AppUIMessage['role']>().notNull(),
  },
  (t) => [d.index().on(t.chatId), d.index().on(t.role)]
)

const chatsMessagesColumns = {
  metadata: () => z.custom<AppMessageMetadata>(),
  role: () => z.enum(['assistant', 'system', 'user']),
}

export const chatsMessagesSelectSchema = createSelectSchema(
  chatsMessages,
  chatsMessagesColumns
)
export const chatsMessagesUpdateSchema = createUpdateSchema(
  chatsMessages,
  chatsMessagesColumns
)

export const chatsMessagesParts = d.snakeCase.table(
  'chats_messages_parts',
  {
    ...baseTable,
    messageId: d
      .uuid()
      .references(() => chatsMessages.id, { onDelete: 'cascade' })
      .notNull(),
    order: d.integer().notNull(),
    part: encryptedJson().$type<AppMessagePart>().notNull(),
  },
  (t) => [d.index().on(t.messageId)]
)

const chatsMessagesPartsColumns = { part: () => z.custom<AppMessagePart>() }

export const chatsMessagesPartsSelectSchema = createSelectSchema(
  chatsMessagesParts,
  chatsMessagesPartsColumns
)
export const chatsMessagesPartsInsertSchema = createInsertSchema(
  chatsMessagesParts,
  chatsMessagesPartsColumns
)
export const chatsMessagesPartsUpdateSchema = createUpdateSchema(
  chatsMessagesParts,
  chatsMessagesPartsColumns
)

export const chatsRelations = defineRelationsPart(
  { chats, chatsMessages, chatsMessagesParts, connectionsResources, users },
  (r) => ({
    chats: {
      connectionResource: r.one.connectionsResources({
        from: r.chats.connectionResourceId,
        to: r.connectionsResources.id,
      }),
      messages: r.many.chatsMessages(),
      user: r.one.users({
        from: r.chats.userId,
        to: r.users.id,
      }),
    },
    chatsMessages: {
      chat: r.one.chats({
        from: r.chatsMessages.chatId,
        to: r.chats.id,
      }),
      parts: r.many.chatsMessagesParts(),
    },
    chatsMessagesParts: {
      message: r.one.chatsMessages({
        from: r.chatsMessagesParts.messageId,
        to: r.chatsMessages.id,
      }),
    },
  })
)
