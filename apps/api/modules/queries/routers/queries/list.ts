import { Effect } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { Queries } from '../../queries'

export const list = orpc.use(authMiddleware).effect(function* listHandler({
  context,
}) {
  return yield* Effect.andThen(Queries, (queries) =>
    queries.list(context.user.id)
  )
})
