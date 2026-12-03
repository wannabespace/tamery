import { Effect } from 'effect'

import { Shares } from '~/modules/shares/shares'
import { authMiddleware, orpc } from '~/orpc'

export const list = orpc.use(authMiddleware).effect(function* listHandler({
  context,
}) {
  return yield* Effect.andThen(Shares, (shares) => shares.list(context.user.id))
})
