import { ChatRpcs, SaveAgentTurn } from '~/modules/chat/rpcs'
import { aiPermissionsMiddleware, legacyCall, orpc } from '~/orpc'

export const saveAgentTurn = orpc
  .use(aiPermissionsMiddleware)
  .input(SaveAgentTurn.payloadSchema)
  .effect(function* saveAgentTurnHandler({ input }) {
    const handler = yield* ChatRpcs.accessHandler('SaveAgentTurn')
    return yield* handler(input, legacyCall)
  })
