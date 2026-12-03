import { AiRpcs } from '~/modules/ai/rpcs'
import { RecordAgentFailure } from '~/modules/ai/rpcs/record-agent-failure'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const recordAgentFailure = orpc
  .use(authMiddleware)
  .input(RecordAgentFailure.payloadSchema)
  .effect(function* recordAgentFailureHandler({ input }) {
    const handler = yield* AiRpcs.accessHandler('RecordAgentFailure')
    return yield* handler(input, legacyCall)
  })
