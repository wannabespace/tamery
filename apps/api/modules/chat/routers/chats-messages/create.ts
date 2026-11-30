import {
  chats,
  chatsMessages,
  chatsMessagesInsertSchema,
} from '@tamery/db/schema'
import { and, eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'
import { Db } from '~/platform/db'

import { chatsMessagesPublisher } from '../../publishers'

export const create = orpc
  .use(aiPermissionsMiddleware)
  .input(chatsMessagesInsertSchema.omit({ updatedAt: true }))
  .errors({
    NOT_FOUND: { message: 'Chat not found' },
  })
  .effect(function* createHandler({ context, errors, input }) {
    yield* requirePermission('ai.chat.use')
    const db = yield* Db
    const [chat] = yield* db.use((query) =>
      query
        .select({ id: chats.id })
        .from(chats)
        .where(
          and(eq(chats.id, input.chatId), eq(chats.userId, context.user.id))
        )
        .limit(1)
    )

    if (!chat) {
      return yield* Effect.fail(errors.NOT_FOUND())
    }

    const [inserted] = yield* db.use((query) =>
      query
        .insert(chatsMessages)
        .values(input)
        .onConflictDoUpdate({
          set: input,
          setWhere: eq(chatsMessages.chatId, input.chatId),
          target: chatsMessages.id,
        })
        .returning()
    )

    if (!inserted) {
      return yield* Effect.die(new Error('Failed to create chat message'))
    }

    const events = yield* chatsMessagesPublisher
    events.publish(context.user.id, {
      type: 'insert',
      value: inserted,
    })
  })
