import { AiRpcs, AiProvidersReorderPayload } from '~/modules/ai/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const reorder = orpc
  .use(authMiddleware)
  .input(AiProvidersReorderPayload)
  .effect(function* reorderHandler({ input }) {
    const handler = yield* AiRpcs.accessHandler('ReorderAiProviders')
    return yield* handler(input, legacyCall)
  })
