import { connectionsInsertSchema } from '@tamery/db/schema'
import { type } from 'arktype'
import { Effect } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { Connections } from '../../connections'

export const create = orpc
  .use(authMiddleware)
  .input(
    connectionsInsertSchema
      .omit('userId', 'workspaceId', 'updatedAt')
      .merge(type({ id: 'string.uuid.v7', 'workspaceId?': 'string | null' }))
  )
  .errors({ FORBIDDEN: {} })
  .effect(function* createHandler({ context, input }) {
    return yield* Effect.andThen(Connections, (connections) =>
      connections.create(context.user.id, input)
    )
  })
