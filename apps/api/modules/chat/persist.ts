import type {
  AppMessageMetadata,
  AppMessagePart,
  AppUIMessage,
} from '@tamery/ai/message'
import {
  lastMessageAwaitsUser,
  messagesFromPartRows,
  waitsForUser,
} from '@tamery/ai/message'
import { ChatStream } from '@tamery/ai/server/features'
import { chats, chatsMessages, chatsMessagesParts } from '@tamery/db/schema'
import type { SafeEntry } from '@tamery/shared/ai/safe-storage'
import { safeStorage } from '@tamery/shared/ai/safe-storage'
import { omit } from '@tamery/shared/utils'
import { getToolName, isDeepEqualData, isToolUIPart } from 'ai'
import { and, asc, desc, eq, gte, inArray } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'

import { SafeEntries } from '~/modules/safe-storage'
import { Db } from '~/platform/db'

import { ChatCompaction } from './compaction'
import {
  chatsChannel,
  chatsMessagesChannel,
  chatsMessagesPartsChannel,
} from './publishers'

const TOOL_OUTPUT_KEYS: ('errorText' | 'output' | 'state')[] = [
  'errorText',
  'output',
  'state',
]

const SPOKEN_KEYS = new Set(['data', 'errorText', 'output', 'text'])

// WARN(security): Only what a part says loses safe storage values: its type, ids and a call's input stay, so the judge reads the statement that runs.
const redactPart = (part: AppMessagePart, entries: SafeEntry[]) =>
  Object.assign(
    safeStorage.redact(part, entries),
    Object.fromEntries(
      Object.entries(part).filter(([key]) => !SPOKEN_KEYS.has(key))
    )
  )

const make = Effect.gen(function* makeChatPersist() {
  const db = yield* Db
  const partEvents = yield* chatsMessagesPartsChannel
  const messageEvents = yield* chatsMessagesChannel
  const chatEvents = yield* chatsChannel
  const compaction = yield* ChatCompaction
  const safeEntries = yield* SafeEntries
  const chatStream = yield* ChatStream

  const refreshActivity = Effect.fn(function* refreshActivity({
    chatId,
    userId,
  }: {
    chatId: string
    userId: string
  }) {
    const chat = yield* db.query.chats.findFirst({
      columns: { lastMessageAt: true, status: true },
      where: { id: { eq: chatId }, userId: { eq: userId } },
      with: {
        messages: {
          columns: { createdAt: true },
          limit: 1,
          orderBy: { createdAt: 'desc', id: 'desc' },
          with: { parts: { columns: { part: true } } },
        },
      },
    })
    if (!chat) {
      return
    }
    const [last] = chat.messages
    const lastMessageAt = last?.createdAt ?? null
    const status =
      last && lastMessageAwaitsUser(last.parts.map(({ part }) => part))
        ? 'waiting'
        : null
    if (
      status === chat.status &&
      lastMessageAt?.getTime() === chat.lastMessageAt?.getTime()
    ) {
      return
    }
    const [updated] = yield* db
      .update(chats)
      .set({ lastMessageAt, status })
      .where(eq(chats.id, chatId))
      .returning()
    if (updated) {
      yield* chatEvents.publish(userId, { type: 'update', value: updated })
    }
  })

  // WARN(sync): Message and part changes go out only through here, or the chat list keeps a stale order and status.
  const publishChanges = ({
    chatId,
    messages = [],
    parts = [],
    userId,
  }: {
    chatId: string
    messages?: Parameters<typeof messageEvents.publish>[1][]
    parts?: Parameters<typeof partEvents.publish>[1][]
    userId: string
  }) =>
    Effect.all(
      [
        ...messages.map((change) => messageEvents.publish(userId, change)),
        ...parts.map((change) => partEvents.publish(userId, change)),
        refreshActivity({ chatId, userId }),
      ],
      { discard: true }
    )

  // WARN(race): Metadata is encrypted, so a patch merges in JS: the row lock keeps two patches from losing each other.
  const patchMetadata = Effect.fn(function* patchMetadata(data: {
    patch: Partial<AppMessageMetadata>
    userId: string
    where: SQL | undefined
  }) {
    const updated = yield* db.transaction(() =>
      Effect.gen(function* lockAndMerge() {
        const [current] = yield* db
          .select({ id: chatsMessages.id, metadata: chatsMessages.metadata })
          .from(chatsMessages)
          .where(data.where)
          .orderBy(desc(chatsMessages.createdAt))
          .limit(1)
          .for('update')
        if (!current) {
          return null
        }
        const [value] = yield* db
          .update(chatsMessages)
          .set({ metadata: { ...current.metadata, ...data.patch } })
          .where(eq(chatsMessages.id, current.id))
          .returning()
        return value ?? null
      })
    )
    if (updated) {
      yield* publishChanges({
        chatId: updated.chatId,
        messages: [{ type: 'update', value: updated }],
        userId: data.userId,
      })
    }
    return updated
  })

  // WARN(race): truncateFrom and persistMessage return their events unpublished: run the result only after any outer transaction commits.
  return {
    /** WARN(race): Call under the turn's claim: true while nothing but the answers known at the pause follows the paused question. */
    isPausedAt: Effect.fn(function* isPausedAt({
      chatId,
      resumeOf: { answerIds, askedId },
    }: {
      chatId: string
      resumeOf: { answerIds: readonly string[]; askedId: string }
    }) {
      const newest = yield* db.query.chatsMessages.findMany({
        columns: { id: true },
        limit: answerIds.length + 1,
        orderBy: { createdAt: 'desc', id: 'desc' },
        where: { chatId: { eq: chatId } },
      })
      const asked = newest.findIndex(({ id }) => id === askedId)
      return (
        asked !== -1 &&
        newest.slice(0, asked).every(({ id }) => answerIds.includes(id))
      )
    }),
    truncateFrom: Effect.fn(function* truncateFrom(data: {
      chatId: string
      messageId: string
      userId: string
    }) {
      const target = yield* db.query.chatsMessages.findFirst({
        columns: { createdAt: true },
        where: { chatId: { eq: data.chatId }, id: { eq: data.messageId } },
      })
      if (!target) {
        return Effect.void
      }
      // WARN(race): Parts go first and on their own: the cascade drops them without an event, so a re-stored turn would show stale parts.
      const { deleted, parts } = yield* db.transaction(() =>
        Effect.gen(function* deleteFromMessage() {
          const rows = yield* db
            .select({ id: chatsMessages.id })
            .from(chatsMessages)
            .where(
              and(
                eq(chatsMessages.chatId, data.chatId),
                gte(chatsMessages.createdAt, target.createdAt)
              )
            )
          const ids = rows.map(({ id }) => id)
          const deletedParts = yield* db
            .delete(chatsMessagesParts)
            .where(inArray(chatsMessagesParts.messageId, ids))
            .returning({ id: chatsMessagesParts.id })
          yield* db.delete(chatsMessages).where(inArray(chatsMessages.id, ids))
          return { deleted: ids, parts: deletedParts }
        })
      )
      const stored = yield* compaction.get(data)
      const cleared = deleted.includes(stored?.throughMessageId ?? '')
        ? yield* compaction.save({
            chatId: data.chatId,
            compaction: null,
            userId: data.userId,
          })
        : Effect.void
      return Effect.all(
        [
          publishChanges({
            ...data,
            messages: deleted.map((key) => ({ key, type: 'delete' })),
            parts: parts.map(({ id }) => ({ key: id, type: 'delete' })),
          }),
          cleared,
        ],
        { discard: true }
      )
    }),
    // WARN(security): The model reads only this: rows stored before a value was added or changed, and agent answers, lose safe storage values here.
    loadMessages: Effect.fn(function* loadMessages(data: {
      chatId: string
      userId: string
    }) {
      const rows = yield* db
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
          asc(chatsMessages.id),
          asc(chatsMessagesParts.order)
        )
      const entries = safeStorage.literalForms(
        yield* safeEntries.values(data.userId)
      )
      return messagesFromPartRows(
        rows.map((row) => ({ ...row, part: redactPart(row.part, entries) }))
      )
    }),
    // WARN(race): Never flag the answer: its row is still being written, and its next persist would replace the flag.
    markStopped: (data: {
      chatId: string
      messageId?: string
      userId: string
    }) =>
      patchMetadata({
        patch: { stopped: true },
        userId: data.userId,
        where: and(
          eq(chatsMessages.chatId, data.chatId),
          data.messageId ? eq(chatsMessages.id, data.messageId) : undefined,
          eq(chatsMessages.role, 'user')
        ),
      }),
    patchMetadata,
    persistMessage: Effect.fn(function* persistMessage(data: {
      chatId: string
      message: AppUIMessage
      userId: string
    }) {
      if (data.message.parts.length === 0) {
        return Effect.void
      }
      // WARN(security): A statement the user ran shows its rows to the model, so they drop safe storage values like a tool output.
      const entries = data.message.parts.some(({ type }) => type === 'data-sql')
        ? safeStorage.literalForms(yield* safeEntries.values(data.userId))
        : []
      const messageParts = data.message.parts.map((part) =>
        part.type === 'data-sql' ? safeStorage.redact(part, entries) : part
      )

      const { message, parts } = yield* db.transaction(() =>
        Effect.gen(function* storeMessage() {
          const [insertedMessage] = yield* db
            .insert(chatsMessages)
            .values({
              chatId: data.chatId,
              id: data.message.id,
              metadata: data.message.metadata ?? null,
              role: data.message.role,
            })
            .onConflictDoNothing()
            .returning()

          if (insertedMessage) {
            const insertedParts = yield* db
              .insert(chatsMessagesParts)
              .values(
                messageParts.map((part, order) => ({
                  messageId: insertedMessage.id,
                  order,
                  part,
                }))
              )
              .returning()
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

          const ownAnswer = and(
            eq(chatsMessages.id, data.message.id),
            eq(chatsMessages.chatId, data.chatId),
            eq(chatsMessages.role, 'assistant')
          )
          // WARN(race): The window's metadata is a copy from the step's start; the rating is the user's and may have changed since.
          const [stored] = yield* db
            .select({ metadata: chatsMessages.metadata })
            .from(chatsMessages)
            .where(ownAnswer)
            .for('update')
          if (!stored) {
            return { message: null, parts: [] }
          }
          const [updatedMessage] = yield* db
            .update(chatsMessages)
            .set({
              metadata: {
                ...data.message.metadata,
                rating: stored.metadata?.rating,
              },
            })
            .where(ownAnswer)
            .returning()
          if (!updatedMessage) {
            return { message: null, parts: [] }
          }

          const existingParts = yield* db
            .select()
            .from(chatsMessagesParts)
            .where(eq(chatsMessagesParts.messageId, updatedMessage.id))
          const byOrder = new Map(existingParts.map((row) => [row.order, row]))
          const changed = yield* Effect.all(
            messageParts.map((part, order) =>
              Effect.gen(function* storePart() {
                const existing = byOrder.get(order)
                if (!existing) {
                  const [value] = yield* db
                    .insert(chatsMessagesParts)
                    .values({ messageId: updatedMessage.id, order, part })
                    .returning()
                  return value && { type: 'insert' as const, value }
                }
                if (isDeepEqualData(existing.part, part)) {
                  return null
                }
                const [value] = yield* db
                  .update(chatsMessagesParts)
                  .set({ part })
                  .where(eq(chatsMessagesParts.id, existing.id))
                  .returning()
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

      return publishChanges({
        ...data,
        messages: message ? [message] : [],
        parts,
      })
    }),
    isStopped: (chatId: string) =>
      db.query.chatsMessages
        .findFirst({
          columns: { metadata: true },
          orderBy: { createdAt: 'desc', id: 'desc' },
          where: { chatId: { eq: chatId }, role: { eq: 'user' } },
        })
        .pipe(Effect.map((question) => !!question?.metadata?.stopped)),
    // WARN(security): A window may only fill in tool outputs: text, steps, usage and call inputs feed turn limits and the judge. False when it changed a stored call.
    persistToolOutputs: Effect.fn(function* persistToolOutputs(data: {
      chatId: string
      message: AppUIMessage
      userId: string
    }) {
      const existingParts = yield* db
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

      const entries = safeStorage.literalForms(
        yield* safeEntries.values(data.userId)
      )
      const answers = new Map(
        data.message.parts
          .filter(isToolUIPart)
          .filter(
            ({ state }) =>
              state === 'output-available' || state === 'output-error'
          )
          .map((part) => [part.toolCallId, part])
      )
      const answered = existingParts.flatMap(({ id, part: stored }) => {
        if (!isToolUIPart(stored)) {
          return []
        }
        const part = answers.get(stored.toolCallId)
        return part ? [{ id, part, stored }] : []
      })
      if (
        answered.some(
          ({ part, stored }) =>
            !isDeepEqualData(
              omit(stored, TOOL_OUTPUT_KEYS),
              omit(part, TOOL_OUTPUT_KEYS)
            )
        )
      ) {
        return false
      }
      const changed = answered.filter(
        ({ part, stored }) => !isDeepEqualData(stored, part)
      )
      const updates = changed.map(({ id, part }) => ({
        id,
        part: redactPart(part, entries),
      }))
      const updated = yield* db.transaction(() =>
        Effect.all(
          updates.map(({ id, part }) =>
            db
              .update(chatsMessagesParts)
              .set({ part })
              .where(eq(chatsMessagesParts.id, id))
              .returning()
          )
        )
      )
      yield* publishChanges({
        ...data,
        parts: updated.flat().map((value) => ({ type: 'update', value })),
      })
      // WARN(race): Only a call the user took after Stop, on the newest step, resumes a stopped turn; an Auto window's call taken before Stop may finish after it.
      if (
        (yield* chatStream.resumesStop(
          data.chatId,
          changed.flatMap(({ part }) =>
            waitsForUser(getToolName(part)) ? [part.toolCallId] : []
          )
        )) &&
        (yield* db.query.chatsMessages.findFirst({
          columns: { id: true },
          orderBy: { createdAt: 'desc', id: 'desc' },
          where: { chatId: { eq: data.chatId } },
        }))?.id === data.message.id
      ) {
        yield* patchMetadata({
          patch: { stopped: undefined },
          userId: data.userId,
          where: and(
            eq(chatsMessages.chatId, data.chatId),
            eq(chatsMessages.role, 'user')
          ),
        })
      }
      return true
    }),
  }
})

export class ChatPersist extends Context.Service<
  ChatPersist,
  Effect.Success<typeof make>
>()('chat/ChatPersist') {
  static readonly layer = Layer.effect(this, make)
}
