import { reorder as handler } from '~/modules/ai/routers/account/ai-providers/reorder'
import { AiProvidersReorderPayload } from '~/modules/ai/rpcs'
import { authMiddleware, orpc } from '~/orpc'

export const reorder = orpc
  .use(authMiddleware)
  .input(AiProvidersReorderPayload)
  .effect(function* reorderHandler({ input }) {
    return yield* handler(input)
  })
