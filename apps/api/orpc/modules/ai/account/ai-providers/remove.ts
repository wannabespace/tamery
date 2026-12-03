import { AiRpcs } from '~/modules/ai/rpcs'
import { RemoveAiProvider } from '~/modules/ai/rpcs/remove-ai-provider'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(RemoveAiProvider.payloadSchema)
  .effect(function* removeHandler({ input }) {
    const handler = yield* AiRpcs.accessHandler('RemoveAiProvider')
    return yield* handler(input, legacyCall)
  })
