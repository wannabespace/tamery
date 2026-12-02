import { aiUsage, chats } from '@tamery/db/schema'
import { and, eq, or, sum } from 'drizzle-orm'
import { Effect } from 'effect'

import { Db } from '~/platform/db'
import { CurrentSession } from '~/rpc/context'
import { requirePermission } from '~/rpc/permissions'

import type { ChatPayload } from '../../rpcs'

export const chatCost = Effect.fn('ai.chatCost')(function* chatCost(
  input: typeof ChatPayload.Type
) {
  const { user } = yield* CurrentSession
  yield* requirePermission('ai.chat.use')
  const db = yield* Db
  const [row] = yield* db
    .select({ cost: sum(aiUsage.cost).mapWith(Number) })
    .from(aiUsage)
    .innerJoin(chats, eq(aiUsage.chatId, chats.id))
    .where(
      and(
        eq(chats.userId, user.id),
        or(eq(chats.id, input.chatId), eq(chats.parentChatId, input.chatId))
      )
    )
  return row?.cost ?? 0
})
