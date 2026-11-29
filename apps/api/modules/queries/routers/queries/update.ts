import { queriesUpdateSchema } from '@tamery/db/schema'
import { Effect } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { Queries } from '../../queries'

export const update = orpc
  .use(authMiddleware)
  .input(
    queriesUpdateSchema
      .pick('name')
      .merge(queriesUpdateSchema.pick('id').required())
  )
  .errors({ NOT_FOUND: {} })
  .effect(function* updateHandler({ context, input }) {
    return yield* Effect.andThen(Queries, (queries) =>
      queries.update(context.user.id, input)
    )
  })
