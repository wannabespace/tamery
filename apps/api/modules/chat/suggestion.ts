import { generateNextPrompt } from '@tamery/ai/features'
import type { AppUIMessage } from '@tamery/ai/message'
import { logProviderError } from '@tamery/ai/provider-error'
import { AiFeature } from '@tamery/ai/usage'
import { chatsMessages } from '@tamery/db/schema'
import { and, eq } from 'drizzle-orm'
import { Cause, Context, Effect, Layer, Option } from 'effect'

import type { AiPayer } from '~/modules/billing'

import { ChatPersist } from './persist'

const make = Effect.gen(function* makeChatSuggestion() {
  const persist = yield* ChatPersist

  return {
    persist: (data: {
      chatId: string
      history: AppUIMessage[]
      message: AppUIMessage
      payer: AiPayer
      userId: string
    }) =>
      Effect.gen(function* persistChatSuggestion() {
        const answer = yield* data.payer.answer(
          {
            chatId: data.chatId,
            feature: AiFeature.ChatSuggestion,
            userId: data.userId,
          },
          (provider, telemetry) =>
            generateNextPrompt({
              key: provider.key,
              messages: [...data.history, data.message],
              telemetry,
            }),
          { inTurn: true }
        )
        const suggestion = Option.getOrNull(answer)
        if (!suggestion) {
          return
        }

        yield* persist.patchMetadata({
          patch: { suggestion },
          userId: data.userId,
          where: and(
            eq(chatsMessages.id, data.message.id),
            eq(chatsMessages.chatId, data.chatId),
            eq(chatsMessages.role, 'assistant')
          ),
        })
      }).pipe(
        Effect.catchCause((cause) =>
          logProviderError(
            `chat suggestion ${data.chatId}`,
            Cause.squash(cause)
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
