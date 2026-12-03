import { AiRpcs, GenerateFilters } from '~/modules/ai/rpcs'
import {
  legacyCall,
  orpc,
  permissionsMiddleware,
  rateLimitMiddleware,
} from '~/orpc'

export const filters = orpc
  .use(permissionsMiddleware)
  .use(
    rateLimitMiddleware({
      key: (context) => context.user.id,
      limit: 100,
      prefix: 'ai-filters:',
      window: '1 hour',
    })
  )
  .input(GenerateFilters.payloadSchema)
  .effect(function* filtersHandler({ input }) {
    const handler = yield* AiRpcs.accessHandler('GenerateFilters')
    return yield* handler(input, legacyCall)
  })
