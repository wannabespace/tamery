import { Effect, Schema } from 'effect'

import { Attachments } from '~/modules/chat/attachments'
import { ChatSession } from '~/modules/chat/session'
import { authMiddleware, orpc } from '~/orpc'

export const attachment = orpc
  .use(authMiddleware)
  .input(
    Schema.Struct({
      chatId: Schema.String.check(Schema.isUUID(7)),
      id: Schema.String.check(Schema.isUUID(7)),
    })
  )
  .errors({ NOT_FOUND: { message: 'Attachment not found' } })
  .effect(function* attachmentHandler({ context, errors, input }) {
    const chatSession = yield* ChatSession
    const owned = yield* chatSession.owned(input.chatId, context.user.id)
    const attachments = yield* Attachments
    const bytes =
      owned &&
      (yield* attachments
        .read(input)
        .pipe(Effect.catchCause(() => Effect.succeed(null))))
    if (!bytes) {
      return yield* Effect.fail(errors.NOT_FOUND())
    }
    return new Blob([bytes])
  })
