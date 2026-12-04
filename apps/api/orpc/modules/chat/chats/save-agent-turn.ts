import { ChatRpcs } from '~/modules/chat/rpcs'
import { SaveAgentTurn } from '~/modules/chat/rpcs/save-agent-turn'
import { aiPermissionsMiddleware, legacyCall, orpc } from '~/orpc'

export const saveAgentTurn = orpc
  .use(aiPermissionsMiddleware)
  .input(SaveAgentTurn.payloadSchema)
  .effect(function* saveAgentTurnHandler({ input }) {
    const handler = yield* ChatRpcs.accessHandler('SaveAgentTurn')
    return yield* handler(input, legacyCall)
  })
