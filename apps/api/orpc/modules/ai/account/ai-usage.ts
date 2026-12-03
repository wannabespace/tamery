import { aiUsage as handler } from '~/modules/ai/routers/account/ai-usage'
import { AiUsagePayload } from '~/modules/ai/rpcs'
import { authMiddleware, orpc } from '~/orpc'

export const aiUsage = orpc
  .use(authMiddleware)
  .input(AiUsagePayload)
  .effect(function* aiUsageHandler({ input }) {
    return yield* handler(input)
  })
