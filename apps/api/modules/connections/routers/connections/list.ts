import { Effect } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { Connections } from '../../connections'

export const list = orpc
  .use(authMiddleware)
  .errors({ INTERNAL_SERVER_ERROR: {} })
  .effect(function* listHandler({ context }) {
    return yield* Effect.andThen(Connections, (connections) =>
      connections.list(context.user.id)
    )
  })
