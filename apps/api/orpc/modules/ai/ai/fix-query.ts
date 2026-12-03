import { Effect } from 'effect'

import { fixQuery as handler } from '~/modules/ai/routers/ai/fix-query'
import { FixQueryPayload } from '~/modules/ai/rpcs'
import { orpc, paidAiMiddleware, permissionsMiddleware } from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'
import { Payer } from '~/rpc/context'

export const fixQuery = orpc
  .use(permissionsMiddleware)
  .use(requirePermissionMiddleware('ai.query.use'))
  .input(FixQueryPayload)
  .use(paidAiMiddleware)
  .effect(function* fixQueryHandler({ context, input }) {
    return yield* handler(input).pipe(
      Effect.provideService(Payer, context.payer)
    )
  })
