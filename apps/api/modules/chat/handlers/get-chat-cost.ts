import { ChatRpcs } from '@tamery/api-contract/chat'
import { CurrentSession } from '@tamery/api-contract/context'
import { aiUsage, chats } from '@tamery/db/schema'
import { and, eq, or, sum } from 'drizzle-orm'
import { Effect } from 'effect'

import { Db } from '~/platform/db'
import { requirePermission } from '~/rpc/permissions'

export const getChatCostHandler = ChatRpcs.toLayerHandler(
  'GetChatCost',
  Effect.gen(function* makeGetChatCost() {
    const db = yield* Db
    return ({ chatId }) =>
      Effect.gen(function* getChatCost() {
        const { user } = yield* CurrentSession
        yield* requirePermission('ai.chat.use')
        const [row] = yield* db
          .select({ cost: sum(aiUsage.cost).mapWith(Number) })
          .from(aiUsage)
          .innerJoin(chats, eq(aiUsage.chatId, chats.id))
          .where(
            and(
              eq(chats.userId, user.id),
              or(eq(chats.id, chatId), eq(chats.parentChatId, chatId))
            )
          )
        return row?.cost ?? 0
      }).pipe(Db.orDie)
  })
)
