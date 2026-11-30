import { compactAt } from '@tamery/ai/models'
import { chats, chatsUpdateSchema } from '@tamery/db/schema'
import { and, eq } from 'drizzle-orm/sql'
import { Schema } from 'effect'
import { z } from 'zod'

import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'
import { Db } from '~/platform/db'

import { chatsPublisher } from '../../publishers'

export const update = orpc
  .use(aiPermissionsMiddleware)
  .input(
    chatsUpdateSchema
      .pick({ id: true, pinnedAt: true, title: true })
      .required({ id: true })
      .extend({
        compactAt: z
          .custom<number | null>(Schema.is(Schema.NullOr(compactAt)))
          .optional(),
      })
  )
  .effect(function* updateHandler({ context, input }) {
    yield* requirePermission('ai.chat.use')
    const { id, ...changes } = input
    const db = yield* Db

    const [chat] = yield* db.use((query) =>
      query
        .update(chats)
        .set(changes)
        .where(and(eq(chats.id, id), eq(chats.userId, context.user.id)))
        .returning()
    )

    if (!chat) {
      return
    }

    const events = yield* chatsPublisher
    events.publish(context.user.id, {
      type: 'update',
      value: chat,
    })
  })
