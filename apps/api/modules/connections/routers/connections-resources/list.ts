import { Effect } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { ConnectionResources } from '../../resources'

export const list = orpc.use(authMiddleware).effect(function* listHandler({
  context,
}) {
  return yield* Effect.andThen(ConnectionResources, (resources) =>
    resources.list(context.user.id)
  )
})
