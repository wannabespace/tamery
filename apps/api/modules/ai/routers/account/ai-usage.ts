import { aiUsage as aiUsageTable } from '@tamery/db/schema'
import { and, count, desc, eq, gte, lte, sql, sum } from 'drizzle-orm'
import { Schema } from 'effect'

import { authMiddleware, orpc } from '~/orpc'
import { Db } from '~/platform/db'

const month = sql<string>`to_char(date_trunc('month', ${aiUsageTable.createdAt}), 'YYYY-MM')`

export const aiUsage = orpc
  .use(authMiddleware)
  .input(
    Schema.Struct({
      from: Schema.optionalKey(Schema.Date),
      to: Schema.optionalKey(Schema.Date),
    })
  )
  .effect(function* aiUsageHandler({ context, input }) {
    const db = yield* Db
    return yield* db
      .select({
        calls: count(),
        cost: sum(aiUsageTable.cost).mapWith(Number),
        inputTokens: sum(aiUsageTable.inputTokens).mapWith(Number),
        free: aiUsageTable.free,
        month,
        outputTokens: sum(aiUsageTable.outputTokens).mapWith(Number),
        ownKey: aiUsageTable.ownKey,
      })
      .from(aiUsageTable)
      .where(
        and(
          eq(aiUsageTable.userId, context.user.id),
          input.from && gte(aiUsageTable.createdAt, input.from),
          input.to && lte(aiUsageTable.createdAt, input.to)
        )
      )
      .groupBy(month, aiUsageTable.ownKey, aiUsageTable.free)
      .orderBy(desc(month), aiUsageTable.ownKey, aiUsageTable.free)
  })
