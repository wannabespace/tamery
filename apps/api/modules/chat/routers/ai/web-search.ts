import { searchWeb } from '@tamery/ai/features'
import { TAMERY_ACCOUNT } from '@tamery/ai/models'
import { logProviderError } from '@tamery/ai/provider-error'
import { AiFeature } from '@tamery/ai/usage'
import { chats } from '@tamery/db/schema'
import { and, eq } from 'drizzle-orm'
import { Effect, Schema } from 'effect'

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
    const searcher = context.payer.providers.find(
      ({ kind }) => kind !== 'endpoint'
    )
    if (!searcher) {
      return yield* Effect.fail(errors.NOT_SUPPORTED())
    }
    return yield* searchWeb({
      key: searcher.key,
      query: input.query,
      signal,
      telemetry: context.payer.telemetry(
        {
          chatId: input.chatId,
          feature: AiFeature.WebSearch,
          userId: context.user.id,
        },
        () => searcher.key !== TAMERY_ACCOUNT
      ),
    }).pipe(
      Effect.catch((error) => {
        logProviderError('web search', error)
        return Effect.fail(errors.INTERNAL_SERVER_ERROR())
      })
    )
  })
