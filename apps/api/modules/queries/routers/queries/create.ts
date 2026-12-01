import { queriesInsertSchema } from '@tamery/db/schema'
import { Effect } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { Queries } from '../../queries'

export const create = orpc
  .use(authMiddleware)
  .input(queriesInsertSchema.omit({ updatedAt: true, userId: true }))
  .errors({ NOT_FOUND: {} })
  .effect(function* createHandler({ context, input }) {
    return yield* Effect.andThen(Queries, (queries) =>
      queries.create(context.user.id, input)
    )
  })
