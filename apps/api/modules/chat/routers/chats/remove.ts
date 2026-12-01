import { chats } from '@tamery/db/schema'
import { and, eq } from 'drizzle-orm'
import { Schema } from 'effect'

import { authMiddleware, orpc } from '~/orpc'
import { Db } from '~/platform/db'

import { chatsPublisher } from '../../publishers'

export const remove = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ id: Schema.String.check(Schema.isUUID(7)) }))
  .effect(function* removeHandler({ context, input }) {
    const db = yield* Db
    yield* db
      .delete(chats)
      .where(and(eq(chats.id, input.id), eq(chats.userId, context.user.id)))

    const events = yield* chatsPublisher
    events.publish(context.user.id, { key: input.id, type: 'delete' })
  })
