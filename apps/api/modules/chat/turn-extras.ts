import type { AppUIMessage } from '@tamery/ai/message'
import { textFromMessage } from '@tamery/ai/message'
import { logProviderError } from '@tamery/ai/provider-error'
import {
  generateChatTitle,
  generateNextPrompt,
  titleFromPrompt,
} from '@tamery/ai/server/features'
import { AiFeature } from '@tamery/ai/usage'
import { chats, chatsMessages } from '@tamery/db/schema'
import { redactSecrets } from '@tamery/shared/telemetry/sanitize-log'
import type { SQL } from 'drizzle-orm'
import { and, eq, isNull } from 'drizzle-orm'
import { Cause, Effect, Option } from 'effect'

import type { AiPayer } from '~/modules/billing'
import type { Db } from '~/platform/db'

import type { ChatPersist } from './persist'
import type { chatsChannel } from './publishers'

interface Owner {
  chatId: string
  payer: AiPayer
  userId: string
}

// WARN(security): The free title from the redacted question claims the chat, so only the claim's owner pays and a failed call still names it.
export const storeTitle = <E>(
  deps: {
    chatEvents: Effect.Success<typeof chatsChannel>
    db: Db['Service']
  },
  data: Omit<Owner, 'payer'> & {
    messages: AppUIMessage[]
    payer: Effect.Effect<AiPayer | null, E>
  }
) =>
  Effect.gen(function* persistChatTitle() {
    const prompt = data.messages
      .filter((message) => message.role === 'user')
      .map(textFromMessage)
      .find(Boolean)
    if (!prompt) {
      return
    }
    const fallback = titleFromPrompt(redactSecrets(prompt))
    const owned = and(eq(chats.id, data.chatId), eq(chats.userId, data.userId))
    const rename = Effect.fn(function* rename(title: string, where: SQL) {
      const [updated] = yield* deps.db
        .update(chats)
        .set({ title })
        .where(and(owned, where))
        .returning()
      if (updated) {
        yield* deps.chatEvents.publish(data.userId, {
          type: 'update',
          value: updated,
        })
      }
      return updated
    })
    const claimed = yield* rename(fallback, isNull(chats.title))
    if (!claimed) {
      return
    }
    const payer = yield* data.payer
    if (!payer) {
      return
    }
    const answer = yield* payer.answer(
      {
        chatId: data.chatId,
        feature: AiFeature.ChatTitle,
        userId: data.userId,
      },
      (provider, telemetry) =>
        generateChatTitle({ key: provider.key, prompt, telemetry })
    )
    const title = Option.getOrNull(answer)
    if (title && title !== fallback) {
      // WARN(contract): The title is encrypted with a random nonce, so SQL cannot match it; any edit since the claim, a rename too, keeps the free title.
      yield* rename(
        redactSecrets(title),
        eq(chats.updatedAt, claimed.updatedAt)
      )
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
        })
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
