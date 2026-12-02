import { generateChatTitle, generateNextPrompt } from '@tamery/ai/features'
import type { AppUIMessage } from '@tamery/ai/message'
import { logProviderError } from '@tamery/ai/provider-error'
import { AiFeature } from '@tamery/ai/usage'
import { chats, chatsMessages } from '@tamery/db/schema'
import { redactSecrets } from '@tamery/shared/sanitize-log'
import { and, eq, isNull } from 'drizzle-orm'
import { Cause, Effect, Option } from 'effect'

import type { AiPayer } from '~/modules/billing'
import type { Db } from '~/platform/db'

import type { ChatPersist } from './persist'
import type { chatsPublisher } from './publishers'

interface Owner {
  chatId: string
  payer: AiPayer
  userId: string
}

export const storeTitle = (
  deps: {
    chatEvents: Effect.Success<typeof chatsPublisher>
    db: Db['Service']
  },
  data: Owner & { messages: AppUIMessage[] }
) =>
  Effect.gen(function* persistChatTitle() {
    const answer = yield* data.payer.answer(
      {
        chatId: data.chatId,
        feature: AiFeature.ChatTitle,
        userId: data.userId,
      },
      (provider, telemetry) =>
        generateChatTitle({
          key: provider.key,
          messages: data.messages,
          telemetry,
        }),
      { inTurn: true }
    )
    const title = Option.getOrNull(answer)
    if (!title) {
      return
    }
    const [updated] = yield* deps.db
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
    if (updated) {
      deps.chatEvents.publish(data.userId, { type: 'update', value: updated })
    }
  }).pipe(
    Effect.catchCause((cause) =>
      logProviderError(`chat title ${data.chatId}`, Cause.squash(cause))
    )
  )

export const storeSuggestion = (
  persist: ChatPersist['Service'],
  data: Owner & { history: AppUIMessage[]; message: AppUIMessage }
) =>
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
      logProviderError(`chat suggestion ${data.chatId}`, Cause.squash(cause))
    )
  )
