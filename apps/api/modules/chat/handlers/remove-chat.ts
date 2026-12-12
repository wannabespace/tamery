import { ChatStream } from '@tamery/ai/server/features'
import { ChatRpcs } from '@tamery/api-contract/chat'
import { CurrentSession } from '@tamery/api-contract/context'
import { chats } from '@tamery/db/schema'
import { and, eq, or } from 'drizzle-orm'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { ChatPersist } from '../persist'
import { chatsChannel } from '../publishers'

export const removeChatHandler = ChatRpcs.toLayerHandler(
  'RemoveChat',
  Effect.gen(function* makeRemoveChat() {
    const chatEvents = yield* chatsChannel
    const chatStream = yield* ChatStream
    const db = yield* Db
    const persist = yield* ChatPersist
    return (input) =>
      Effect.gen(function* removeChat() {
        const { user } = yield* CurrentSession
        const removed = yield* db
          .select({ id: chats.id })
          .from(chats)
          .where(
            and(
              eq(chats.userId, user.id),
              or(eq(chats.id, input.id), eq(chats.parentChatId, input.id))
            )
          )
        // WARN(race): Stop before deleting: the delete cascades to subagents, and a stream whose chat is gone is no longer `owned` by anyone who could stop it.
        yield* Effect.forEach(
          removed,
          ({ id }) =>
            Effect.andThen(
              persist.markStopped({ chatId: id, userId: user.id }),
              chatStream.stop(id)
            ),
          { concurrency: 'unbounded', discard: true }
        )
        yield* db
          .delete(chats)
          .where(and(eq(chats.id, input.id), eq(chats.userId, user.id)))
        yield* chatEvents.publish(user.id, { key: input.id, type: 'delete' })
      }).pipe(Db.orDie)
  })
)
