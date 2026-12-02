import { updateQuery as runUpdateQuery } from '@tamery/ai/features'
import { AI_QUERY_LIMITS } from '@tamery/ai/limits'
import { AiFeature } from '@tamery/ai/usage'
import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { Effect, Schema } from 'effect'

import { orpc, paidAiMiddleware, permissionsMiddleware } from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'

import { providerFailed } from '../../provider-failed'

export const updateQuery = orpc
  .use(permissionsMiddleware)
  .use(requirePermissionMiddleware('ai.query.use'))
  .input(
    Schema.Struct({
      context: Schema.String.check(Schema.isMaxLength(AI_QUERY_LIMITS.context)),
      editor: Schema.String.check(Schema.isMaxLength(AI_QUERY_LIMITS.query)),
      images: Schema.Array(
        Schema.instanceOf(File).check(
          Schema.makeFilter(
            (image) =>
              image.type.startsWith('image/') &&
              image.size <= AI_QUERY_LIMITS.imageBytes,
            {
              expected: `an image of at most ${AI_QUERY_LIMITS.imageBytes} bytes`,
            }
          )
        )
      ).check(Schema.isMaxLength(AI_QUERY_LIMITS.images)),
      prompt: Schema.String.check(Schema.isMaxLength(AI_QUERY_LIMITS.prompt)),
      query: Schema.String.check(Schema.isMaxLength(AI_QUERY_LIMITS.query)),
      type: Schema.Enum(ConnectionType),
    })
  )
  .use(paidAiMiddleware)
  .errors({
    INTERNAL_SERVER_ERROR: { message: 'Edit with AI failed. Try again.' },
  })
  .effect(function* updateQueryHandler({ context, errors, input, signal }) {
    return yield* runUpdateQuery({
      connectionType: input.type,
      context: input.context,
      editor: input.editor,
      images: [...input.images],
      prompt: input.prompt,
      signal,
      query: input.query,
      telemetry: context.payer.telemetry(
        { feature: AiFeature.UpdateQuery, userId: context.user.id },
        () => context.payer.providers[0]
      ),
    }).pipe(
      Effect.orDie,
      providerFailed('query edit', errors.INTERNAL_SERVER_ERROR)
    )
  })
