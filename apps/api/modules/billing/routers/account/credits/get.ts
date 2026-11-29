import { Effect } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { Credits } from '../../../credits'

export const get = orpc.use(authMiddleware).effect(function* getHandler({
  context,
}) {
  return yield* Effect.andThen(Credits, (credits) =>
    credits.get(context.user.id)
  )
})
