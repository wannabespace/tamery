import { ChatRpcs, ChatsMessagesUpdatePayload } from '~/modules/chat/rpcs'
import { aiPermissionsMiddleware, legacyCall, orpc } from '~/orpc'

export const update = orpc
  .use(aiPermissionsMiddleware)
  .input(ChatsMessagesUpdatePayload)
  .effect(function* updateHandler({ input }) {
    const handler = yield* ChatRpcs.accessHandler('RateChatMessage')
    return yield* handler(input, legacyCall)
  })
