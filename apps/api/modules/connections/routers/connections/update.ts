import { connectionsUpdateSchema } from '@tamery/db/schema'
import { Effect } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { Connections } from '../../connections'

export const update = orpc
  .use(authMiddleware)
  .input(
    connectionsUpdateSchema
      .omit('createdAt', 'updatedAt', 'userId', 'workspaceId', 'syncType')
      .merge(connectionsUpdateSchema.pick('id').required())
  )
  .errors({ NOT_FOUND: {} })
  .effect(function* updateHandler({ context, input }) {
    return yield* Effect.andThen(Connections, (connections) =>
      connections.update(context.user.id, input)
    )
  })
