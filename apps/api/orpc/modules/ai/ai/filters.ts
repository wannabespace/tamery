import { AiRpcs, GenerateFilters } from '~/modules/ai/rpcs'
import {
  legacyCall,
  orpc,
  permissionsMiddleware,
  rateLimitMiddleware,
} from '~/orpc'

export const filters = orpc
  .use(permissionsMiddleware)
  .use(rateLimitMiddleware(GenerateFilters))
  .input(GenerateFilters.payloadSchema)
  .effect(function* filtersHandler({ input }) {
    const handler = yield* AiRpcs.accessHandler('GenerateFilters')
    return yield* handler(input, legacyCall)
  })
