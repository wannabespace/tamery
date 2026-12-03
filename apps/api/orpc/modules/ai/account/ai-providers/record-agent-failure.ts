import { recordAgentFailure as handler } from '~/modules/ai/routers/account/ai-providers/record-agent-failure'
import { AiProvidersRecordAgentFailurePayload } from '~/modules/ai/rpcs'
import { authMiddleware, orpc } from '~/orpc'

export const recordAgentFailure = orpc
  .use(authMiddleware)
  .input(AiProvidersRecordAgentFailurePayload)
  .effect(function* recordAgentFailureHandler({ input }) {
    return yield* handler(input)
  })
