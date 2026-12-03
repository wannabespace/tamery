import { base64ToBytes } from '@tamery/shared/base64'
import { Predicate } from 'effect'

import { ChatRpcs } from '~/modules/chat/rpcs'
import { GetChatAttachment } from '~/modules/chat/rpcs/get-chat-attachment'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const attachment = orpc
  .use(authMiddleware)
  .input(GetChatAttachment.payloadSchema)
  .effect(function* attachmentHandler({ input }) {
    const handler = yield* ChatRpcs.accessHandler('GetChatAttachment')
    const base64 = yield* handler(input, legacyCall)
    return Predicate.isString(base64)
      ? new Blob([base64ToBytes(base64)])
      : base64
  })
