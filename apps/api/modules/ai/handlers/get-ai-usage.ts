import { AiRpcs } from '@tamery/api-contract/ai'
import { CurrentSession } from '@tamery/api-contract/context'
import { aiUsage as aiUsageTable } from '@tamery/db/schema'
import { and, count, desc, eq, gte, lte, sql, sum } from 'drizzle-orm'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

const month = sql<string>`to_char(date_trunc('month', ${aiUsageTable.createdAt}), 'YYYY-MM')`

export const getAiUsageHandler = AiRpcs.toLayerHandler(
  'GetAiUsage',
  Effect.gen(function* makeGetAiUsage() {
    const db = yield* Db
    return ({ from, to }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        db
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
              from && gte(aiUsageTable.createdAt, from),
              to && lte(aiUsageTable.createdAt, to)
            )
          )
          .groupBy(month, aiUsageTable.ownKey)
          .orderBy(desc(month), aiUsageTable.ownKey)
      ).pipe(Db.orDie)
  })
)
