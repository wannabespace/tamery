import { afterCompaction, compactMessages } from '@tamery/ai/features'
import type {
  AppUIMessage,
  ChatCompaction as Compaction,
} from '@tamery/ai/message'
import type { PayingKey } from '@tamery/ai/models'
import { logProviderError } from '@tamery/ai/provider-error'
import { chats } from '@tamery/db/schema'
import type { TelemetryOptions } from 'ai'
import { and, eq } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'

import { Db } from '~/platform/db'

import { chatsPublisher } from './publishers'

const make = Effect.gen(function* makeChatCompaction() {
  const db = yield* Db

  const save = Effect.fn(function* save(data: {
    chatId: string
    compaction: Compaction | null
    userId: string
  }) {
    const [updated] = yield* db.use((query) =>
      query
        .update(chats)
        .set({ compaction: data.compaction })
        .where(and(eq(chats.id, data.chatId), eq(chats.userId, data.userId)))
        .returning()
    )
    if (updated) {
      chatsPublisher.publish(data.userId, { type: 'update', value: updated })
    }
  })

  return {
    compact: Effect.fn(function* compact(data: {
      chatId: string
      history: AppUIMessage[]
      key: PayingKey
      previous: Compaction | null
      telemetry?: TelemetryOptions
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
      const next = yield* Effect.tryPromise({
        catch: (error) => error,
        try: () =>
          compactMessages({
            key: data.key,
            messages: older,
            previous: previous?.summary,
            telemetry: data.telemetry,
          }),
      }).pipe(
        Effect.catch((error) =>
          Effect.sync(() => {
            logProviderError('chat compaction', error)
            return null
          })
        )
      )
      if (!next) {
        return previous
      }
      yield* save({
        chatId: data.chatId,
        compaction: next,
        userId: data.userId,
      })
      return next
    }),
    get: (data: { chatId: string; userId: string }) =>
      db
        .use((query) =>
          query.query.chats.findFirst({
            columns: { compaction: true },
            where: { id: { eq: data.chatId }, userId: { eq: data.userId } },
          })
        )
        .pipe(Effect.map((chat) => chat?.compaction ?? null)),
    save,
  }
})

export class ChatCompaction extends Context.Service<
  ChatCompaction,
  Effect.Success<typeof make>
>()('chat/ChatCompaction') {
  static readonly layer = Layer.effect(this, make)
}
