import { compactAt } from '@tamery/ai/models'
import { chats, chatsUpdateSchema } from '@tamery/db/schema'
import { type } from 'arktype'
import { and, eq } from 'drizzle-orm/sql'
import { Schema } from 'effect'

import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'
import { Db } from '~/platform/db'

import { chatsPublisher } from '../../publishers'

export const update = orpc
  .use(aiPermissionsMiddleware)
  .input(
    chatsUpdateSchema
      .pick('pinnedAt', 'title')
      .merge(chatsUpdateSchema.pick('id').required())
      .merge(
        type({
          'compactAt?': Schema.toStandardSchemaV1(Schema.NullOr(compactAt)),
        })
      )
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

    chatsPublisher.publish(context.user.id, {
      type: 'update',
      value: chat,
    })
  })
