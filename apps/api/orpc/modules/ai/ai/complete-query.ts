import { AiRpcs } from '~/modules/ai/rpcs'
import { CompleteQuery } from '~/modules/ai/rpcs/complete-query'
import {
  legacyCall,
  orpc,
  permissionsMiddleware,
  rateLimitMiddleware,
} from '~/orpc'

export const completeQuery = orpc
  .use(permissionsMiddleware)
  .use(rateLimitMiddleware(CompleteQuery))
  .input(CompleteQuery.payloadSchema)
  .effect(function* completeQueryHandler({ input }) {
    const handler = yield* AiRpcs.accessHandler('CompleteQuery')
    return yield* handler(input, legacyCall)
  })
