import { add as handler } from '~/modules/ai/routers/account/ai-providers/add'
import { AiProvidersAddPayload } from '~/modules/ai/rpcs'
import { authMiddleware, orpc } from '~/orpc'

export const add = orpc
  .use(authMiddleware)
  .input(AiProvidersAddPayload)
  .effect(function* addHandler({ input }) {
    return yield* handler(input)
  })
