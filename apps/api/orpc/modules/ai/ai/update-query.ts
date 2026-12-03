import { AI_QUERY_LIMITS } from '@tamery/ai/limits'
import { Effect, Schema } from 'effect'

import { updateQuery as handler } from '~/modules/ai/routers/ai/update-query'
import { UpdateQueryPayload } from '~/modules/ai/rpcs'
import { orpc, paidAiMiddleware, permissionsMiddleware } from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'
import { Payer } from '~/rpc/context'

export const updateQuery = orpc
  .use(permissionsMiddleware)
  .use(requirePermissionMiddleware('ai.query.use'))
  .input(
    Schema.Struct({
      ...UpdateQueryPayload.fields,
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
    })
  )
  .use(paidAiMiddleware)
  .effect(function* updateQueryHandler({ context, input }) {
    const images = yield* Effect.promise(() =>
      Promise.all(
        input.images.map(async (image) => ({
          data: await image.bytes(),
          type: image.type,
        }))
      )
    )
    return yield* handler({ ...input, images }).pipe(
      Effect.provideService(Payer, context.payer)
    )
  })
