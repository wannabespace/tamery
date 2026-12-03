import { Effect } from 'effect'

import { Credits } from '~/modules/billing/credits'
import { authMiddleware, orpc } from '~/orpc'

export const get = orpc.use(authMiddleware).effect(function* getHandler({
  context,
}) {
  return yield* Effect.andThen(Credits, (credits) =>
    credits.get(context.user.id)
  )
})
