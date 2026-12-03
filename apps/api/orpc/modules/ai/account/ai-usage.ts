import { AiRpcs, GetAiUsage } from '~/modules/ai/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const aiUsage = orpc
  .use(authMiddleware)
  .input(GetAiUsage.payloadSchema)
  .effect(function* aiUsageHandler({ input }) {
    const handler = yield* AiRpcs.accessHandler('GetAiUsage')
    return yield* handler(input, legacyCall)
  })
