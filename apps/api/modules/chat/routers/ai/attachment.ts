import { Effect, Schema } from 'effect'

import { authMiddleware, orpc } from '~/orpc'
import { Db } from '~/platform/db'

import { Attachments } from '../../attachments'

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
    const db = yield* Db
    const owned = yield* db.use((query) =>
      query.query.chats.findFirst({
        columns: { id: true },
        where: { id: { eq: input.chatId }, userId: { eq: context.user.id } },
      })
    )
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
