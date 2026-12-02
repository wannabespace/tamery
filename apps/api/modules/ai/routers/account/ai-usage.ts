import { aiUsage as aiUsageTable } from '@tamery/db/schema'
import { and, count, desc, eq, gte, lte, sql, sum } from 'drizzle-orm'
import { Effect } from 'effect'

import { Db } from '~/platform/db'
import { CurrentSession } from '~/rpc/context'

import type { AiUsagePayload } from '../../rpcs'

const month = sql<string>`to_char(date_trunc('month', ${aiUsageTable.createdAt}), 'YYYY-MM')`

export const aiUsage = Effect.fn('account.aiUsage')(function* aiUsage(
  input: typeof AiUsagePayload.Type
) {
  const { user } = yield* CurrentSession
  const db = yield* Db
  return yield* db
    .select({
      calls: count(),
      cost: sum(aiUsageTable.cost).mapWith(Number),
      inputTokens: sum(aiUsageTable.inputTokens).mapWith(Number),
      month,
      outputTokens: sum(aiUsageTable.outputTokens).mapWith(Number),
      ownKey: aiUsageTable.ownKey,
    })
    .from(aiUsageTable)
    .where(
      and(
        eq(aiUsageTable.userId, user.id),
        input.from && gte(aiUsageTable.createdAt, input.from),
        input.to && lte(aiUsageTable.createdAt, input.to)
      )
    )
    .groupBy(month, aiUsageTable.ownKey)
    .orderBy(desc(month), aiUsageTable.ownKey)
})
