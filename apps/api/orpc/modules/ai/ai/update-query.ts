import { AI_QUERY_LIMITS } from '@tamery/ai/limits'
import { Effect, Schema } from 'effect'

import { AiRpcs } from '~/modules/ai/rpcs'
import { UpdateQuery } from '~/modules/ai/rpcs/update-query'
import {
  legacyCall,
  paidAiMiddleware,
  permissionsMiddleware,
  orpc,
} from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'
import { Payer } from '~/rpc/context'

export const updateQuery = orpc
  .use(permissionsMiddleware)
  .use(requirePermissionMiddleware('ai.query.use'))
  .input(
    Schema.Struct({
      ...UpdateQuery.payloadSchema.fields,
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
    const handler = yield* AiRpcs.accessHandler('UpdateQuery')
    const images = yield* Effect.promise(() =>
      Promise.all(
        input.images.map(async (image) => ({
          data: await image.bytes(),
          type: image.type,
        }))
      )
    )
    return yield* handler({ ...input, images }, legacyCall).pipe(
      Effect.provideService(Payer, context.payer)
    )
  })
