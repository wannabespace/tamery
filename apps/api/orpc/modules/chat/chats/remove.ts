import { ChatRpcs, ChatsRemovePayload } from '~/modules/chat/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(ChatsRemovePayload)
  .effect(function* removeHandler({ input }) {
    const handler = yield* ChatRpcs.accessHandler('RemoveChat')
    return yield* handler(input, legacyCall)
  })
