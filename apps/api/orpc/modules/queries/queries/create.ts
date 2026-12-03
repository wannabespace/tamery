import { queriesInsertSchema } from '@tamery/db/schema'
import { Effect } from 'effect'

import { Queries } from '~/modules/queries/queries'
import { authMiddleware, orpc } from '~/orpc'

export const create = orpc
  .use(authMiddleware)
  .input(queriesInsertSchema.omit({ updatedAt: true, userId: true }))
  .errors({ NOT_FOUND: {} })
  .effect(function* createHandler({ context, input }) {
    return yield* Effect.andThen(Queries, (queries) =>
      queries.create(context.user.id, input)
    )
  })
