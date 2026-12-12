import { AiFeature } from '@tamery/ai/usage'
import { ChatRpcs } from '@tamery/api-contract/chat'
import { CurrentSession } from '@tamery/api-contract/context'
import { InternalError } from '@tamery/shared/errors/http'
import { Effect, Option } from 'effect'

import { AiProviders } from '~/modules/billing'
import { Db } from '~/platform/db'

import { Attachments } from '../attachments'
import { ChatCompaction } from '../compaction'
import { payForChat } from '../payer'
import { ChatPersist } from '../persist'

export const compactChatHandler = ChatRpcs.toLayerHandler(
  'CompactChat',
  Effect.gen(function* makeCompactChat() {
    const aiProviders = yield* AiProviders
    const attachments = yield* Attachments
    const chatCompaction = yield* ChatCompaction
    const persist = yield* ChatPersist
    return ({ chatId, providerId }) =>
      Effect.gen(function* compactChat() {
        const { user } = yield* CurrentSession
        const payer = yield* payForChat(aiProviders, providerId)
        const owner = { chatId, userId: user.id }
        const history = yield* persist.loadMessages(owner)
        if (history.length === 0) {
          return false
        }
        const sent = yield* attachments.forModel(history)
        const previous = yield* chatCompaction.get(owner)
        const next = yield* payer
          .answer(
            { ...owner, feature: AiFeature.Chat },
            (provider, telemetry) =>
              chatCompaction.compact({
                ...owner,
                history: sent,
                key: provider.key,
                previous,
                signal: null,
                telemetry,
              })
          )
          .pipe(
            Effect.catchTag(['ProviderFailure', 'ProviderRefused'], () =>
              Effect.fail(
                new InternalError({
                  message: 'Compacting failed. Try again.',
                })
              )
            )
          )
        return Option.exists(
          next,
          (compacted) =>
            !!compacted &&
            compacted.throughMessageId !== previous?.throughMessageId
        )
      }).pipe(Db.orDie)
  })
)
