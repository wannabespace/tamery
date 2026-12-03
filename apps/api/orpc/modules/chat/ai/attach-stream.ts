import { AttachChatStream, ChatRpcs } from '~/modules/chat/rpcs'
import { aiPermissionsMiddleware, legacyCall, orpc } from '~/orpc'
import { toLegacyStream } from '~/orpc/lib/sync'
import { requirePermissionMiddleware } from '~/orpc/permissions'

export const attachStream = orpc
  .use(aiPermissionsMiddleware)
  .use(requirePermissionMiddleware('ai.chat.use'))
  .input(AttachChatStream.payloadSchema)
  .effect(function* attachStreamHandler({ input }) {
    const handler = yield* ChatRpcs.accessHandler('AttachChatStream')
    return yield* toLegacyStream(handler(input, legacyCall))
  })
