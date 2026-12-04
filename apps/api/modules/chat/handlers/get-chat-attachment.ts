import { NotFound } from '@tamery/shared/errors/http'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Attachments } from '../attachments'
import { ChatRpcs } from '../rpcs'
import { ChatSession } from '../session'

export const getChatAttachmentHandler = ChatRpcs.toLayerHandler(
  'GetChatAttachment',
  Effect.gen(function* makeGetChatAttachment() {
    const attachments = yield* Attachments
    const chatSession = yield* ChatSession
    return (input) =>
      Effect.gen(function* getChatAttachment() {
        const { user } = yield* CurrentSession
        const owned = yield* chatSession.owned(input.chatId, user.id)
        const bytes =
          owned &&
          (yield* attachments
            .read(input)
            .pipe(Effect.catchCause(() => Effect.succeed(null))))
        if (!bytes) {
          return yield* new NotFound({ message: 'Attachment not found' })
        }
        return Buffer.from(bytes).toString('base64')
      })
  })
)
