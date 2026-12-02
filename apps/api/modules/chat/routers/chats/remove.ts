import { ChatStream } from '@tamery/ai/features'
import { chats } from '@tamery/db/schema'
import { and, eq, or } from 'drizzle-orm'
import { Effect } from 'effect'

import { Db } from '~/platform/db'
import { CurrentSession } from '~/rpc/context'

import { ChatPersist } from '../../persist'
import { chatsPublisher } from '../../publishers'
import type { ChatsRemovePayload } from '../../rpcs'

export const remove = Effect.fn('chats.remove')(function* remove(
  input: typeof ChatsRemovePayload.Type
) {
  const { user } = yield* CurrentSession
  const db = yield* Db
  const persist = yield* ChatPersist
  const chatStream = yield* ChatStream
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

  const events = yield* chatsPublisher
  events.publish(user.id, { key: input.id, type: 'delete' })
})
