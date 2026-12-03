import { AiRpcs, AiProvidersAddPayload } from '~/modules/ai/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const add = orpc
  .use(authMiddleware)
  .input(AiProvidersAddPayload)
  .effect(function* addHandler({ input }) {
    const handler = yield* AiRpcs.accessHandler('AddAiProvider')
    return yield* handler(input, legacyCall)
  })
