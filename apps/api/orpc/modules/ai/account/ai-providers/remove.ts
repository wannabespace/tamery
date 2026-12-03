import { AiRpcs, AiProvidersIdPayload } from '~/modules/ai/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(AiProvidersIdPayload)
  .effect(function* removeHandler({ input }) {
    const handler = yield* AiRpcs.accessHandler('RemoveAiProvider')
    return yield* handler(input, legacyCall)
  })
