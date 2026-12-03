import { ChatRpcs, RateChatMessage } from '~/modules/chat/rpcs'
import { aiPermissionsMiddleware, legacyCall, orpc } from '~/orpc'

export const update = orpc
  .use(aiPermissionsMiddleware)
  .input(RateChatMessage.payloadSchema)
  .effect(function* updateHandler({ input }) {
    const handler = yield* ChatRpcs.accessHandler('RateChatMessage')
    return yield* handler(input, legacyCall)
  })
