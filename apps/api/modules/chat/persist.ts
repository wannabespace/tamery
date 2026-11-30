import type { AppUIMessage } from '@tamery/ai/message'
import { messagesFromPartRows } from '@tamery/ai/message'
import { chats, chatsMessages, chatsMessagesParts } from '@tamery/db/schema'
import { omit } from '@tamery/shared/utils'
import { isDeepEqualData, isToolUIPart } from 'ai'
import { and, asc, desc, eq, gte, inArray } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'

import { Db } from '~/platform/db'

import { ChatCompaction } from './compaction'
import {
  chatsMessagesPartsPublisher,
  chatsMessagesPublisher,
} from './publishers'

const TOOL_OUTPUT_KEYS: ('errorText' | 'output' | 'state')[] = [
  'errorText',
  'output',
  'state',
]

const make = Effect.gen(function* makeChatPersist() {
  const db = yield* Db
  const partEvents = yield* chatsMessagesPartsPublisher
  const messageEvents = yield* chatsMessagesPublisher
  const compaction = yield* ChatCompaction

  return {
    truncateFrom: Effect.fn(function* truncateFrom(data: {
      chatId: string
      messageId: string
      userId: string
    }) {
      const target = yield* db.use((query) =>
        query.query.chatsMessages.findFirst({
          columns: { createdAt: true },
          where: { chatId: { eq: data.chatId }, id: { eq: data.messageId } },
        })
      )
      if (!target) {
        return
      }
      // WARN: Parts go first and on their own: the cascade drops them without an event, so a re-stored turn would show stale parts.
      const { deleted, parts } = yield* db.transaction(
        db.use(async (query) => {
          const rows = await query
            .select({ id: chatsMessages.id })
            .from(chatsMessages)
            .where(
              and(
                eq(chatsMessages.chatId, data.chatId),
                gte(chatsMessages.createdAt, target.createdAt)
              )
            )
            .orderBy(desc(chatsMessages.createdAt))
          const ids = rows.map(({ id }) => id)
          const deletedParts = await query
            .delete(chatsMessagesParts)
            .where(inArray(chatsMessagesParts.messageId, ids))
            .returning({
              id: chatsMessagesParts.id,
              messageId: chatsMessagesParts.messageId,
            })
          await query
            .delete(chatsMessages)
            .where(inArray(chatsMessages.id, ids))
          return { deleted: ids, parts: deletedParts }
        })
      )
      for (const id of deleted) {
        for (const part of parts.filter(({ messageId }) => messageId === id)) {
          partEvents.publish(data.userId, {
            key: part.id,
            type: 'delete',
          })
        }
        messageEvents.publish(data.userId, { key: id, type: 'delete' })
      }
      const stored = yield* compaction.get(data)
      if (deleted.some((id) => id === stored?.throughMessageId)) {
        yield* compaction.save({
          chatId: data.chatId,
          compaction: null,
          userId: data.userId,
        })
      }
    }),
    loadMessages: (data: { chatId: string; userId: string }) =>
      db
        .use((query) =>
          query
            .select({
              messageId: chatsMessages.id,
              metadata: chatsMessages.metadata,
              order: chatsMessagesParts.order,
              part: chatsMessagesParts.part,
              role: chatsMessages.role,
            })
            .from(chatsMessages)
            .innerJoin(chats, eq(chatsMessages.chatId, chats.id))
            .innerJoin(
              chatsMessagesParts,
              eq(chatsMessagesParts.messageId, chatsMessages.id)
            )
            .where(
              and(
                eq(chatsMessages.chatId, data.chatId),
                eq(chats.userId, data.userId)
              )
            )
            .orderBy(
              asc(chatsMessages.createdAt),
              asc(chatsMessagesParts.order)
            )
        )
        .pipe(Effect.map((rows) => messagesFromPartRows(rows))),
    // WARN: Never flag the answer: its row is still being written, and its next persist would replace the flag.
    markStopped: Effect.fn(function* markStopped(data: {
      chatId: string
      messageId?: string
      userId: string
    }) {
      const lastAsked = yield* db.use((query) =>
        query.query.chatsMessages.findFirst({
          columns: { id: true, metadata: true },
          orderBy: { createdAt: 'desc' },
          where: {
            chatId: { eq: data.chatId },
            ...(data.messageId ? { id: { eq: data.messageId } } : {}),
            role: { eq: 'user' },
          },
        })
      )

      if (!lastAsked) {
        return
      }

      const [updated] = yield* db.use((query) =>
        query
          .update(chatsMessages)
          .set({ metadata: { ...lastAsked.metadata, stopped: true } })
          .where(eq(chatsMessages.id, lastAsked.id))
          .returning()
      )

      if (updated) {
        messageEvents.publish(data.userId, {
          type: 'update',
          value: updated,
        })
      }
    }),
    persistMessage: Effect.fn(function* persistMessage(data: {
      chatId: string
      message: AppUIMessage
      userId: string
    }) {
      if (data.message.parts.length === 0) {
        return
      }

      const { message, parts } = yield* db.transaction(
        Effect.gen(function* storeMessage() {
          const [insertedMessage] = yield* db.use((query) =>
            query
              .insert(chatsMessages)
              .values({
                chatId: data.chatId,
                id: data.message.id,
                metadata: data.message.metadata ?? null,
                role: data.message.role,
              })
              .onConflictDoNothing()
              .returning()
          )

          if (insertedMessage) {
            const insertedParts = yield* db.use((query) =>
              query
                .insert(chatsMessagesParts)
                .values(
                  data.message.parts.map((part, order) => ({
                    messageId: insertedMessage.id,
                    order,
                    part,
                  }))
                )
                .returning()
            )
            return {
              message: { type: 'insert' as const, value: insertedMessage },
              parts: insertedParts.map((value) => ({
                type: 'insert' as const,
                value,
              })),
            }
          }

          if (data.message.role !== 'assistant') {
            return { message: null, parts: [] }
          }

          const [updatedMessage] = yield* db.use((query) =>
            query
              .update(chatsMessages)
              .set({ metadata: data.message.metadata ?? null })
              .where(
                and(
                  eq(chatsMessages.id, data.message.id),
                  eq(chatsMessages.chatId, data.chatId),
                  eq(chatsMessages.role, 'assistant')
                )
              )
              .returning()
          )
          if (!updatedMessage) {
            return { message: null, parts: [] }
          }

          const existingParts = yield* db.use((query) =>
            query
              .select()
              .from(chatsMessagesParts)
              .where(eq(chatsMessagesParts.messageId, updatedMessage.id))
          )
          const byOrder = new Map(existingParts.map((row) => [row.order, row]))
          const changed = yield* Effect.all(
            data.message.parts.map((part, order) =>
              Effect.gen(function* storePart() {
                const existing = byOrder.get(order)
                if (!existing) {
                  const [value] = yield* db.use((query) =>
                    query
                      .insert(chatsMessagesParts)
                      .values({ messageId: updatedMessage.id, order, part })
                      .returning()
                  )
                  return value && { type: 'insert' as const, value }
                }
                if (isDeepEqualData(existing.part, part)) {
                  return null
                }
                const [value] = yield* db.use((query) =>
                  query
                    .update(chatsMessagesParts)
                    .set({ part })
                    .where(eq(chatsMessagesParts.id, existing.id))
                    .returning()
                )
                return value && { type: 'update' as const, value }
              })
            )
          )
          return {
            message: { type: 'update' as const, value: updatedMessage },
            parts: changed.filter((item) => !!item),
          }
        })
      )

      if (message) {
        messageEvents.publish(data.userId, message)
      }
      for (const part of parts) {
        partEvents.publish(data.userId, part)
      }
    }),
    // WARN: A window may only fill in tool outputs: text, steps, usage and call inputs feed turn limits and the approval judge.
    persistToolOutputs: Effect.fn(function* persistToolOutputs(data: {
      chatId: string
      message: AppUIMessage
      userId: string
    }) {
      const existingParts = yield* db.use((query) =>
        query
          .select({
            id: chatsMessagesParts.id,
            order: chatsMessagesParts.order,
            part: chatsMessagesParts.part,
          })
          .from(chatsMessagesParts)
          .innerJoin(
            chatsMessages,
            eq(chatsMessagesParts.messageId, chatsMessages.id)
          )
          .where(
            and(
              eq(chatsMessages.id, data.message.id),
              eq(chatsMessages.chatId, data.chatId),
              eq(chatsMessages.role, 'assistant')
            )
          )
      )

      const updates = existingParts.flatMap((existing) => {
        const part = data.message.parts[existing.order]
        return isToolUIPart(existing.part) &&
          part &&
          isToolUIPart(part) &&
          (part.state === 'output-available' ||
            part.state === 'output-error') &&
          isDeepEqualData(
            omit(existing.part, TOOL_OUTPUT_KEYS),
            omit(part, TOOL_OUTPUT_KEYS)
          ) &&
          !isDeepEqualData(existing.part, part)
          ? [{ id: existing.id, part }]
          : []
      })
      const updated = yield* db.transaction(
        Effect.all(
          updates.map(({ id, part }) =>
            db
              .use((query) =>
                query
                  .update(chatsMessagesParts)
                  .set({ part })
                  .where(eq(chatsMessagesParts.id, id))
                  .returning()
              )
              .pipe(Effect.map(([value]) => value))
          )
        )
      )
      for (const value of updated) {
        if (value) {
          partEvents.publish(data.userId, {
            type: 'update',
            value,
          })
        }
      }
    }),
  }
})

export class ChatPersist extends Context.Service<
  ChatPersist,
  Effect.Success<typeof make>
>()('chat/ChatPersist') {
  static readonly layer = Layer.effect(this, make)
}
