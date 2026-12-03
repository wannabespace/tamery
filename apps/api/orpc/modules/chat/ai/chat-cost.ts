import { ChatRpcs, GetChatCost } from '~/modules/chat/rpcs'
import { aiPermissionsMiddleware, legacyCall, orpc } from '~/orpc'

export const chatCost = orpc
  .use(aiPermissionsMiddleware)
  .input(GetChatCost.payloadSchema)
  .effect(function* chatCostHandler({ input }) {
    const handler = yield* ChatRpcs.accessHandler('GetChatCost')
    return yield* handler(input, legacyCall)
  })
