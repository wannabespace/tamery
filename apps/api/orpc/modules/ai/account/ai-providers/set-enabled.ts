import { setEnabled as handler } from '~/modules/ai/routers/account/ai-providers/set-enabled'
import { AiProvidersSetEnabledPayload } from '~/modules/ai/rpcs'
import { authMiddleware, orpc } from '~/orpc'

export const setEnabled = orpc
  .use(authMiddleware)
  .input(AiProvidersSetEnabledPayload)
  .effect(function* setEnabledHandler({ input }) {
    return yield* handler(input)
  })
