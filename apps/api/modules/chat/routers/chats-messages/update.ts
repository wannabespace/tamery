import {
  chats,
  chatsMessages,
  chatsMessagesUpdateSchema,
} from '@tamery/db/schema'
import { and, eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'
import { Db } from '~/platform/db'

import { chatsMessagesPublisher } from '../../publishers'

export const update = orpc
  .use(aiPermissionsMiddleware)
  .input(
    chatsMessagesUpdateSchema
      .omit({ chatId: true, createdAt: true, updatedAt: true })
      .required({ id: true })
  )
  .errors({
    NOT_FOUND: { message: 'Chat message not found' },
  })
  .effect(function* updateHandler({ context, errors, input }) {
    yield* requirePermission('ai.chat.use')
    const db = yield* Db
    const [found] = yield* db.use((query) =>
      query
        .select({ chatId: chatsMessages.chatId, userId: chats.userId })
        .from(chatsMessages)
        .innerJoin(chats, eq(chatsMessages.chatId, chats.id))
        .where(
          and(eq(chatsMessages.id, input.id), eq(chats.userId, context.user.id))
        )
    )

    if (!found) {
      return yield* Effect.fail(errors.NOT_FOUND())
    }

    const [message] = yield* db.use((query) =>
      query
        .update(chatsMessages)
        .set(input)
        .where(eq(chatsMessages.id, input.id))
        .returning()
    )

    if (!message) {
      return yield* Effect.fail(
        errors.NOT_FOUND({ message: 'Chat message not found after update' })
      )
    }

    const events = yield* chatsMessagesPublisher
    events.publish(context.user.id, {
      type: 'update',
      value: message,
    })
  })
