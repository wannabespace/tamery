import { aiUsage, chats } from '@tamery/db/schema'
import { and, eq, or, sum } from 'drizzle-orm'
import { Schema } from 'effect'

import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'
import { Db } from '~/platform/db'

export const chatCost = orpc
  .use(aiPermissionsMiddleware)
  .input(Schema.Struct({ chatId: Schema.String.check(Schema.isUUID(7)) }))
  .effect(function* chatCostHandler({ context, input }) {
    yield* requirePermission('ai.chat.use')
    const db = yield* Db
    const [row] = yield* db.use((query) =>
      query
        .select({ cost: sum(aiUsage.cost).mapWith(Number) })
        .from(aiUsage)
        .innerJoin(chats, eq(aiUsage.chatId, chats.id))
        .where(
          and(
            eq(chats.userId, context.user.id),
            or(eq(chats.id, input.chatId), eq(chats.parentChatId, input.chatId))
          )
        )
    )
    return row?.cost ?? 0
  })
