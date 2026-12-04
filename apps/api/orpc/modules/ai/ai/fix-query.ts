import { Effect } from 'effect'

import { AiRpcs } from '~/modules/ai/rpcs'
import { FixQuery } from '~/modules/ai/rpcs/fix-query'
import {
  legacyCall,
  paidAiMiddleware,
  permissionsMiddleware,
  orpc,
} from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'
import { Payer } from '~/rpc/context'

export const fixQuery = orpc
  .use(permissionsMiddleware)
  .use(requirePermissionMiddleware('ai.query.use'))
  .input(FixQuery.payloadSchema)
  .use(paidAiMiddleware)
  .effect(function* fixQueryHandler({ context, input }) {
    const handler = yield* AiRpcs.accessHandler('FixQuery')
    return yield* handler(input, legacyCall).pipe(
      Effect.provideService(Payer, context.payer)
    )
  })
