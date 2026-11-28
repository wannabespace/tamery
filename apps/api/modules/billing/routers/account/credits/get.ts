import { authMiddleware, orpc } from '~/orpc'

import { credits } from '../../../credits'

export const get = orpc.use(authMiddleware).effect(function* getHandler({
  context,
}) {
  return yield* credits.get(context.user.id)
})
