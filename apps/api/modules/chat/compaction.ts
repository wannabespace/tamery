import { afterCompaction, compactMessages } from '@tamery/ai/features'
import type {
  AppUIMessage,
  ChatCompaction as Compaction,
} from '@tamery/ai/message'
import type { PayingKey } from '@tamery/ai/models'
import { chats } from '@tamery/db/schema'
import { safeStorage } from '@tamery/shared/safe-storage'
import type { TelemetryOptions } from 'ai'
import { and, eq } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'

import { SafeEntries } from '~/modules/safe-storage'
import { Db } from '~/platform/db'

import { chatsPublisher } from './publishers'

const make = Effect.gen(function* makeChatCompaction() {
  const db = yield* Db
  const chatEvents = yield* chatsPublisher
  const safeEntries = yield* SafeEntries

  // WARN(security): A summary feeds every later prompt, so one written before a value was added loses it on read too.
  const redact = Effect.fn(function* redact(
    compaction: Compaction | null,
    userId: string
  ) {
    if (!compaction) {
      return null
    }
    const entries = safeStorage.literalForms(yield* safeEntries.values(userId))
    return {
      ...compaction,
      summary: safeStorage.redact(compaction.summary, entries),
    }
  })

  const save = Effect.fn(function* save(data: {
    chatId: string
    compaction: Compaction | null
    userId: string
  }) {
    const [updated] = yield* db
      .update(chats)
      .set({ compaction: data.compaction })
      .where(and(eq(chats.id, data.chatId), eq(chats.userId, data.userId)))
      .returning()
    return Effect.sync(() => {
      if (updated) {
        chatEvents.publish(data.userId, { type: 'update', value: updated })
      }
    })
  })

  return {
    compact: Effect.fn(function* compact(data: {
      chatId: string
      history: AppUIMessage[]
      key: PayingKey
      previous: Compaction | null
      signal: AbortSignal | null
      telemetry: TelemetryOptions
      userId: string
    }) {
      const { previous } = data
      const lastUser = data.history.findLastIndex(
        (message) => message.role === 'user'
      )
      const older = afterCompaction(
        data.history.slice(0, Math.max(lastUser, 0)),
        previous
      )
      if (older.length === 0) {
        return previous
      }
      const next = yield* compactMessages({
        key: data.key,
        messages: older,
        previous: previous?.summary,
        signal: data.signal,
        telemetry: data.telemetry,
      })
      if (!next) {
        return previous
      }
      const redacted = yield* redact(next, data.userId)
      yield* save({
        chatId: data.chatId,
        compaction: redacted,
        userId: data.userId,
      }).pipe(Effect.flatten)
      return redacted
    }),
    get: Effect.fn(function* get(data: { chatId: string; userId: string }) {
      const chat = yield* db.query.chats.findFirst({
        columns: { compaction: true },
        where: { id: { eq: data.chatId }, userId: { eq: data.userId } },
      })
      return yield* redact(chat?.compaction ?? null, data.userId)
    }),
    save,
  }
})

export class ChatCompaction extends Context.Service<
  ChatCompaction,
  Effect.Success<typeof make>
>()('chat/ChatCompaction') {
  static readonly layer = Layer.effect(this, make)
}
