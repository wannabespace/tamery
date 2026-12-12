import { searchWeb } from '@tamery/ai/server/features'
import { AiFeature } from '@tamery/ai/usage'
import { ChatRpcs } from '@tamery/api-contract/chat'
import { CurrentSession } from '@tamery/api-contract/context'
import { WebSearchNotSupported } from '@tamery/shared/errors/chat'
import { InternalError, NotFound } from '@tamery/shared/errors/http'
import { Effect, Option } from 'effect'

import { AiProviders } from '~/modules/billing'
import { withAbortSignal } from '~/platform/abort-signal'
import { Db } from '~/platform/db'

import { payForChat } from '../payer'
import { ChatSession } from '../session'

export const searchWebHandler = ChatRpcs.toLayerHandler(
  'SearchWeb',
  Effect.gen(function* makeSearchWeb() {
    const aiProviders = yield* AiProviders
    const chatSession = yield* ChatSession
    return (input) =>
      Effect.gen(function* searchTheWeb() {
        const { user } = yield* CurrentSession
        const payer = yield* payForChat(aiProviders, input.providerId)
        if (!(yield* chatSession.owned(input.chatId, user.id))) {
          return yield* new NotFound({ message: 'Chat not found.' })
        }
        const found = yield* withAbortSignal((signal) =>
          payer.answer(
            {
              chatId: input.chatId,
              feature: AiFeature.WebSearch,
              userId: user.id,
            },
            (searcher, telemetry) =>
              searcher.kind === 'endpoint'
                ? null
                : searchWeb({
                    key: searcher.key,
                    query: input.query,
                    signal,
                    telemetry,
                  })
          )
        ).pipe(
          Effect.catchTag(['ProviderFailure', 'ProviderRefused'], () =>
            Effect.fail(
              new InternalError({
                message: 'The web search failed. Try again.',
              })
            )
          )
        )
        if (Option.isNone(found)) {
          return yield* new WebSearchNotSupported()
        }
        return found.value
      }).pipe(Db.orDie)
  })
)
