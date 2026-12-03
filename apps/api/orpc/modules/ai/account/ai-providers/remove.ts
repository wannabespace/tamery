import { remove as handler } from '~/modules/ai/routers/account/ai-providers/remove'
import { AiProvidersIdPayload } from '~/modules/ai/rpcs'
import { authMiddleware, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(AiProvidersIdPayload)
  .effect(function* removeHandler({ input }) {
    return yield* handler(input)
  })
