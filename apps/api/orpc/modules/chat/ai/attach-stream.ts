import { ChatRpcs } from '~/modules/chat/rpcs'
import { AttachChatStream } from '~/modules/chat/rpcs/attach-chat-stream'
import { aiPermissionsMiddleware, legacyCall, orpc } from '~/orpc'
import { legacyStream } from '~/orpc/lib/sync'
import { requirePermissionMiddleware } from '~/orpc/permissions'

export const attachStream = orpc
  .use(aiPermissionsMiddleware)
  .use(requirePermissionMiddleware('ai.chat.use'))
  .input(AttachChatStream.payloadSchema)
  .effect(function* attachStreamHandler({ input }) {
    const handler = yield* ChatRpcs.accessHandler('AttachChatStream')
    return yield* legacyStream(handler(input, legacyCall))
  })
