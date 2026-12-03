import { AiRpcs } from '~/modules/ai/rpcs'
import { ReorderAiProviders } from '~/modules/ai/rpcs/reorder-ai-providers'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const reorder = orpc
  .use(authMiddleware)
  .input(ReorderAiProviders.payloadSchema)
  .effect(function* reorderHandler({ input }) {
    const handler = yield* AiRpcs.accessHandler('ReorderAiProviders')
    return yield* handler(input, legacyCall)
  })
