import { ChatRpcs } from '~/modules/chat/rpcs'
import { RateChatMessage } from '~/modules/chat/rpcs/rate-chat-message'
import { aiPermissionsMiddleware, legacyCall, orpc } from '~/orpc'

export const update = orpc
  .use(aiPermissionsMiddleware)
  .input(RateChatMessage.payloadSchema)
  .effect(function* updateHandler({ input }) {
    const handler = yield* ChatRpcs.accessHandler('RateChatMessage')
    return yield* handler(input, legacyCall)
  })
