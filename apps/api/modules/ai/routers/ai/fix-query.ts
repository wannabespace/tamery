import { fixQuery as runFixQuery } from '@tamery/ai/features'
import { AI_QUERY_LIMITS } from '@tamery/ai/limits'
import { AiFeature } from '@tamery/ai/usage'
import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { Effect, Schema } from 'effect'

import { orpc, paidAiMiddleware, permissionsMiddleware } from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'

import { providerFailed } from '../../provider-failed'

export const fixQuery = orpc
  .use(permissionsMiddleware)
  .use(requirePermissionMiddleware('ai.query.use'))
  .input(
    Schema.Struct({
      context: Schema.String.check(Schema.isMaxLength(AI_QUERY_LIMITS.context)),
      editor: Schema.String.check(Schema.isMaxLength(AI_QUERY_LIMITS.query)),
      error: Schema.String.check(Schema.isMaxLength(AI_QUERY_LIMITS.error)),
      query: Schema.String.check(Schema.isMaxLength(AI_QUERY_LIMITS.query)),
      type: Schema.Enum(ConnectionType),
    })
  )
  .use(paidAiMiddleware)
  .errors({
    INTERNAL_SERVER_ERROR: { message: 'Fix with AI failed. Try again.' },
  })
  .effect(function* fixQueryHandler({ context, errors, input, signal }) {
    return yield* runFixQuery({
      connectionType: input.type,
      context: input.context,
      editor: input.editor,
      error: input.error,
      signal,
      query: input.query,
      telemetry: context.payer.telemetry(
        { feature: AiFeature.FixQuery, userId: context.user.id },
        () => context.payer.providers[0]
      ),
    }).pipe(
      Effect.orDie,
      providerFailed('query fix', errors.INTERNAL_SERVER_ERROR)
    )
  })
