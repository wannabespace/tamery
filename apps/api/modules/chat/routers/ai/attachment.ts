import { NotFound } from '@tamery/shared/errors/http'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Attachments } from '../../attachments'
import type { AiAttachmentPayload } from '../../rpcs'
import { ChatSession } from '../../session'

export const attachment = Effect.fn('ai.attachment')(function* attachment(
  input: typeof AiAttachmentPayload.Type
) {
  const { user } = yield* CurrentSession
  const chatSession = yield* ChatSession
  const owned = yield* chatSession.owned(input.chatId, user.id)
  const attachments = yield* Attachments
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
