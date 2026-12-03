import { ChatRpcs } from '~/modules/chat/rpcs'
import { RemoveChat } from '~/modules/chat/rpcs/remove-chat'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(RemoveChat.payloadSchema)
  .effect(function* removeHandler({ input }) {
    const handler = yield* ChatRpcs.accessHandler('RemoveChat')
    return yield* handler(input, legacyCall)
  })
