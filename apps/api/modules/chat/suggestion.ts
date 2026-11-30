import { generateNextPrompt } from '@tamery/ai/features'
import type { AppUIMessage } from '@tamery/ai/message'
import { logProviderError } from '@tamery/ai/provider-error'
import { AiFeature } from '@tamery/ai/usage'
import { chatsMessages } from '@tamery/db/schema'
import { and, eq } from 'drizzle-orm'
import { Cause, Context, Effect, Layer } from 'effect'

import type { AiPayer } from '~/modules/billing'
import { isTamery } from '~/modules/billing'
import { Db } from '~/platform/db'

import { chatsMessagesPublisher } from './publishers'

const make = Effect.gen(function* makeChatSuggestion() {
  const db = yield* Db

  return {
    persist: (data: {
      chatId: string
      history: AppUIMessage[]
      message: AppUIMessage
      payer: AiPayer
      userId: string
    }) =>
      Effect.gen(function* persistChatSuggestion() {
        const suggestion = yield* data.payer.answer((provider) =>
          generateNextPrompt({
            key: provider.key,
            messages: [...data.history, data.message],
            telemetry: data.payer.telemetry(
              {
                chatId: data.chatId,
                feature: AiFeature.ChatSuggestion,
                userId: data.userId,
              },
              () => !isTamery(provider)
            ),
          })
        )
        if (!suggestion) {
          return
        }

        const where = and(
          eq(chatsMessages.id, data.message.id),
          eq(chatsMessages.chatId, data.chatId),
          eq(chatsMessages.role, 'assistant')
        )
        const updated = yield* db.transaction(
          db.use(async (query) => {
            const [current] = await query
              .select({ metadata: chatsMessages.metadata })
              .from(chatsMessages)
              .where(where)
            if (!current) {
              return null
            }
            const [value] = await query
              .update(chatsMessages)
              .set({ metadata: { ...current.metadata, suggestion } })
              .where(where)
              .returning()
            return value
          })
        )

        if (updated) {
          chatsMessagesPublisher.publish(data.userId, {
            type: 'update',
            value: updated,
          })
        }
      }).pipe(
        Effect.catchCause((cause) =>
          Effect.sync(() =>
            logProviderError(
              `chat suggestion ${data.chatId}`,
              Cause.squash(cause)
            )
          )
        )
      ),
  }
})

export class ChatSuggestion extends Context.Service<
  ChatSuggestion,
  Effect.Success<typeof make>
>()('chat/ChatSuggestion') {
  static readonly layer = Layer.effect(this, make)
}
