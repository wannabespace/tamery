import { AiRpcs, AiUsagePayload } from '~/modules/ai/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const aiUsage = orpc
  .use(authMiddleware)
  .input(AiUsagePayload)
  .effect(function* aiUsageHandler({ input }) {
    const handler = yield* AiRpcs.accessHandler('GetAiUsage')
    return yield* handler(input, legacyCall)
  })
