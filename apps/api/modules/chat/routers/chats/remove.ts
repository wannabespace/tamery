import { chats } from '@tamery/db/schema'
import { and, eq, inArray } from 'drizzle-orm'
import { Effect, Schema, SchemaTransformation } from 'effect'

import { authMiddleware, orpc } from '~/orpc'
import { Db } from '~/platform/db'

import { chatsPublisher } from '../../publishers'

const removeInput = Schema.Struct({
  id: Schema.String.check(Schema.isUUID(7)),
})

export const remove = orpc
  .use(authMiddleware)
  .input(
    Schema.Union([removeInput, Schema.Array(removeInput)]).pipe(
      Schema.decodeTo(
        Schema.Array(removeInput),
        SchemaTransformation.transform({
          decode: (data) => ('id' in data ? [data] : data),
          encode: (data) => data,
        })
      )
    )
  )
  .errors({
    BAD_REQUEST: { message: 'No chats to remove' },
  })
  .effect(function* removeHandler({ context, errors, input }) {
    if (input.length === 0) {
      return yield* Effect.fail(errors.BAD_REQUEST())
    }

    const db = yield* Db
    yield* db.use((query) =>
      query.delete(chats).where(
        and(
          inArray(
            chats.id,
            input.map((item) => item.id)
          ),
          eq(chats.userId, context.user.id)
        )
      )
    )

    const events = yield* chatsPublisher
    for (const item of input) {
      events.publish(context.user.id, {
        key: item.id,
        type: 'delete',
      })
    }
  })
