import { generateChatTitle } from '@tamery/ai/features'
import type { AppUIMessage } from '@tamery/ai/message'
import { logProviderError } from '@tamery/ai/provider-error'
import { AiFeature } from '@tamery/ai/usage'
import { chats } from '@tamery/db/schema'
import { redactSecrets } from '@tamery/shared/sanitize-log'
import { and, eq, isNull } from 'drizzle-orm'
import { Cause, Context, Effect, Layer } from 'effect'

import type { AiPayer } from '~/modules/billing'
import { isTamery } from '~/modules/billing'
import { Db } from '~/platform/db'

import { chatsPublisher } from './publishers'

const make = Effect.gen(function* makeChatTitle() {
  const db = yield* Db

  return {
    persist: (data: {
      chatId: string
      messages: AppUIMessage[]
      payer: AiPayer
      userId: string
    }) =>
      Effect.gen(function* persistChatTitle() {
        const title = yield* data.payer.answer((provider) =>
          generateChatTitle({
            key: provider.key,
            messages: data.messages,
            telemetry: data.payer.telemetry(
              {
                chatId: data.chatId,
                feature: AiFeature.ChatTitle,
                userId: data.userId,
              },
              () => !isTamery(provider)
            ),
          })
        )
        if (!title) {
          return
        }

        const [updated] = yield* db.use((query) =>
          query
            .update(chats)
            .set({ title: redactSecrets(title) })
            .where(
              and(
                eq(chats.id, data.chatId),
                eq(chats.userId, data.userId),
                isNull(chats.title)
              )
            )
            .returning()
        )

        if (updated) {
          chatsPublisher.publish(data.userId, {
            type: 'update',
            value: updated,
          })
        }
      }).pipe(
        Effect.catchCause((cause) =>
          Effect.sync(() =>
            logProviderError(`chat title ${data.chatId}`, Cause.squash(cause))
          )
        )
      ),
  }
})

export class ChatTitle extends Context.Service<
  ChatTitle,
  Effect.Success<typeof make>
>()('chat/ChatTitle') {
  static readonly layer = Layer.effect(this, make)
}
