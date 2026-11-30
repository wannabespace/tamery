import { searchWeb } from '@tamery/ai/features'
import { logProviderError } from '@tamery/ai/provider-error'
import { AiFeature } from '@tamery/ai/usage'
import { chats } from '@tamery/db/schema'
import { and, eq } from 'drizzle-orm'
import { Effect, Schema } from 'effect'

import { isTamery } from '~/modules/billing'
import { aiPermissionsMiddleware, orpc, paidAiMiddleware } from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'
import { Db } from '~/platform/db'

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
    const db = yield* Db
    const [chat] = yield* db.use((query) =>
      query
        .select({ id: chats.id })
        .from(chats)
        .where(
          and(eq(chats.id, input.chatId), eq(chats.userId, context.user.id))
        )
    )
    if (!chat) {
      return yield* Effect.fail(errors.NOT_FOUND())
    }
    const found = yield* context.payer
      .answer((searcher) =>
        searcher.kind === 'endpoint'
          ? null
          : searchWeb({
              key: searcher.key,
              query: input.query,
              signal,
              telemetry: context.payer.telemetry(
                {
                  chatId: input.chatId,
                  feature: AiFeature.WebSearch,
                  userId: context.user.id,
                },
                () => !isTamery(searcher)
              ),
            })
      )
      .pipe(
        Effect.catchTag(['ProviderFailure', 'ProviderRefused'], (error) => {
          logProviderError('web search', error)
          return Effect.fail(errors.INTERNAL_SERVER_ERROR())
        })
      )
    return found ?? (yield* Effect.fail(errors.NOT_SUPPORTED()))
  })
