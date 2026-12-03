import { chats, chatsMessages } from '@tamery/db/schema'
import { and, eq, inArray } from 'drizzle-orm'
import { Effect, Schema } from 'effect'

import { ChatPersist } from '~/modules/chat/persist'
import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'
import { Db } from '~/platform/db'

export const update = orpc
  .use(aiPermissionsMiddleware)
  .input(
    Schema.Struct({
      id: Schema.String.check(Schema.isUUID(7)),
      rating: Schema.NullOr(Schema.Literals(['down', 'up'])),
    })
  )
  .errors({
    NOT_FOUND: { message: 'Chat message not found' },
  })
  .effect(function* updateHandler({ context, errors, input }) {
    yield* requirePermission('ai.chat.use')
    const db = yield* Db
    const persist = yield* ChatPersist
    const updated = yield* persist.patchMetadata({
      patch: { rating: input.rating ?? undefined },
      userId: context.user.id,
      where: and(
        eq(chatsMessages.id, input.id),
        inArray(
          chatsMessages.chatId,
          db
            .select({ id: chats.id })
            .from(chats)
            .where(eq(chats.userId, context.user.id))
        )
      ),
    })
    if (!updated) {
      return yield* Effect.fail(errors.NOT_FOUND())
    }
  })
