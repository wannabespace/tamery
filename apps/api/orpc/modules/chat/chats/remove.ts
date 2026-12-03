import { ChatStream } from '@tamery/ai/features'
import { chats } from '@tamery/db/schema'
import { and, eq, or } from 'drizzle-orm'
import { Effect, Schema } from 'effect'

import { ChatPersist } from '~/modules/chat/persist'
import { chatsPublisher } from '~/modules/chat/publishers'
import { authMiddleware, orpc } from '~/orpc'
import { Db } from '~/platform/db'

export const remove = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ id: Schema.String.check(Schema.isUUID(7)) }))
  .effect(function* removeHandler({ context, input }) {
    const db = yield* Db
    const persist = yield* ChatPersist
    const chatStream = yield* ChatStream
    const removed = yield* db
      .select({ id: chats.id })
      .from(chats)
      .where(
        and(
          eq(chats.userId, context.user.id),
          or(eq(chats.id, input.id), eq(chats.parentChatId, input.id))
        )
      )
    // WARN(race): Stop before deleting: the delete cascades to subagents, and a stream whose chat is gone is no longer `owned` by anyone who could stop it.
    yield* Effect.forEach(
      removed,
      ({ id }) =>
        Effect.andThen(
          persist.markStopped({ chatId: id, userId: context.user.id }),
          chatStream.stop(id)
        ),
      { concurrency: 'unbounded', discard: true }
    )
    yield* db
      .delete(chats)
      .where(and(eq(chats.id, input.id), eq(chats.userId, context.user.id)))

    const events = yield* chatsPublisher
    events.publish(context.user.id, { key: input.id, type: 'delete' })
  })
