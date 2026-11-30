import { chats, chatsMessages } from '@tamery/db/schema'
import { and, eq, inArray, or } from 'drizzle-orm'
import { Effect, Schema, SchemaTransformation } from 'effect'

import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'
import { Db } from '~/platform/db'

import { chatsMessagesPublisher } from '../../publishers'

const removeInput = Schema.Struct({
  chatId: Schema.String.check(Schema.isUUID(7)),
  id: Schema.String.check(Schema.isUUID(7)),
})

export const remove = orpc
  .use(aiPermissionsMiddleware)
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
    BAD_REQUEST: { message: 'No chat messages to remove' },
  })
  .effect(function* removeHandler({ context, errors, input }) {
    yield* requirePermission('ai.chat.use')
    if (input.length === 0) {
      return yield* Effect.fail(errors.BAD_REQUEST())
    }

    const db = yield* Db
    const toRemove = yield* db.use((query) =>
      query
        .select({ id: chatsMessages.id })
        .from(chatsMessages)
        .innerJoin(chats, eq(chatsMessages.chatId, chats.id))
        .where(
          and(
            eq(chats.userId, context.user.id),
            or(
              ...input.map((item) =>
                and(
                  eq(chatsMessages.id, item.id),
                  eq(chatsMessages.chatId, item.chatId)
                )
              )
            )
          )
        )
    )

    yield* db.use((query) =>
      query.delete(chatsMessages).where(
        inArray(
          chatsMessages.id,
          toRemove.map((item) => item.id)
        )
      )
    )

    const events = yield* chatsMessagesPublisher
    for (const item of toRemove) {
      events.publish(context.user.id, {
        key: item.id,
        type: 'delete',
      })
    }
  })
