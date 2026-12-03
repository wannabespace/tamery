import { searchWeb } from '@tamery/ai/features'
import { AiFeature } from '@tamery/ai/usage'
import { Effect, Option, Schema } from 'effect'

import { ChatSession } from '~/modules/chat/session'
import { aiPermissionsMiddleware, orpc, paidAiMiddleware } from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'

const QUERY_LIMIT = 500

export const webSearch = orpc
  .use(aiPermissionsMiddleware)
  .use(requirePermissionMiddleware('ai.chat.use'))
  .input(
    Schema.Struct({
      chatId: Schema.String.check(Schema.isUUID(7)),
      query: Schema.String.check(
        Schema.isMinLength(1),
        Schema.isMaxLength(QUERY_LIMIT)
      ),
    })
  )
  .errors({
    INTERNAL_SERVER_ERROR: { message: 'The web search failed. Try again.' },
    NOT_SUPPORTED: {
      message:
        'Web search needs an AI key or Tamery credits: a custom endpoint cannot search.',
    },
    NOT_FOUND: { message: 'Chat not found.' },
  })
  .use(paidAiMiddleware)
  .effect(function* webSearchHandler({ context, errors, input, signal }) {
    const chatSession = yield* ChatSession
    if (!(yield* chatSession.owned(input.chatId, context.user.id))) {
      return yield* Effect.fail(errors.NOT_FOUND())
    }
    const found = yield* context.payer
      .answer(
        {
          chatId: input.chatId,
          feature: AiFeature.WebSearch,
          userId: context.user.id,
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
      .pipe(
        Effect.catchTag(['ProviderFailure', 'ProviderRefused'], () =>
          Effect.fail(errors.INTERNAL_SERVER_ERROR())
        )
      )
    if (Option.isNone(found)) {
      return yield* Effect.fail(errors.NOT_SUPPORTED())
    }
    return found.value
  })
