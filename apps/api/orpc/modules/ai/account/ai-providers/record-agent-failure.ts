import { AiRpcs, AiProvidersRecordAgentFailurePayload } from '~/modules/ai/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const recordAgentFailure = orpc
  .use(authMiddleware)
  .input(AiProvidersRecordAgentFailurePayload)
  .effect(function* recordAgentFailureHandler({ input }) {
    const handler = yield* AiRpcs.accessHandler('RecordAgentFailure')
    return yield* handler(input, legacyCall)
  })
