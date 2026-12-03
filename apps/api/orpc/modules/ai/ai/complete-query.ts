import { AiRpcs, CompleteQuery } from '~/modules/ai/rpcs'
import {
  legacyCall,
  orpc,
  permissionsMiddleware,
  rateLimitMiddleware,
} from '~/orpc'

export const completeQuery = orpc
  .use(permissionsMiddleware)
  .use(
    rateLimitMiddleware({
      key: (context) => context.user.id,
      limit: 1200,
      prefix: 'ai-complete-query:',
      window: '1 hour',
    })
  )
  .input(CompleteQuery.payloadSchema)
  .effect(function* completeQueryHandler({ input }) {
    const handler = yield* AiRpcs.accessHandler('CompleteQuery')
    return yield* handler(input, legacyCall)
  })
