import { ChatPayload, ChatRpcs } from '~/modules/chat/rpcs'
import { aiPermissionsMiddleware, legacyCall, orpc } from '~/orpc'

export const abortStream = orpc
  .use(aiPermissionsMiddleware)
  .input(ChatPayload)
  .effect(function* abortStreamHandler({ input }) {
    const handler = yield* ChatRpcs.accessHandler('AbortChatStream')
    return yield* handler(input, legacyCall)
  })
