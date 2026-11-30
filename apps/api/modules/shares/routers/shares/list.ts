import { Effect } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { Shares } from '../../shares'

export const list = orpc.use(authMiddleware).effect(function* listHandler({
  context,
}) {
  return yield* Effect.andThen(Shares, (shares) => shares.list(context.user.id))
})
