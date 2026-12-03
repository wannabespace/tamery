import { AiRpcs, AiProvidersSetEnabledPayload } from '~/modules/ai/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const setEnabled = orpc
  .use(authMiddleware)
  .input(AiProvidersSetEnabledPayload)
  .effect(function* setEnabledHandler({ input }) {
    const handler = yield* AiRpcs.accessHandler('SetAiProviderEnabled')
    return yield* handler(input, legacyCall)
  })
