import { queriesUpdateSchema } from '@tamery/db/schema'
import { Effect } from 'effect'

import { Queries } from '~/modules/queries/queries'
import { authMiddleware, orpc } from '~/orpc'

export const update = orpc
  .use(authMiddleware)
  .input(
    queriesUpdateSchema.pick({ id: true, name: true }).required({ id: true })
  )
  .errors({ NOT_FOUND: {} })
  .effect(function* updateHandler({ context, input }) {
    return yield* Effect.andThen(Queries, (queries) =>
      queries.update(context.user.id, input)
    )
  })
