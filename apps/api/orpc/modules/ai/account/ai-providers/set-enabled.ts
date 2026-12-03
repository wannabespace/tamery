import { AiRpcs } from '~/modules/ai/rpcs'
import { SetAiProviderEnabled } from '~/modules/ai/rpcs/set-ai-provider-enabled'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const setEnabled = orpc
  .use(authMiddleware)
  .input(SetAiProviderEnabled.payloadSchema)
  .effect(function* setEnabledHandler({ input }) {
    const handler = yield* AiRpcs.accessHandler('SetAiProviderEnabled')
    return yield* handler(input, legacyCall)
  })
