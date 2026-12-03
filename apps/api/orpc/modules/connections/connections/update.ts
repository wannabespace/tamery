import { connectionsUpdateSchema } from '@tamery/db/schema'
import { Effect } from 'effect'

import { Connections } from '~/modules/connections/connections'
import { authMiddleware, orpc } from '~/orpc'

export const update = orpc
  .use(authMiddleware)
  .input(
    connectionsUpdateSchema
      .omit({
        createdAt: true,
        syncType: true,
        updatedAt: true,
        userId: true,
        workspaceId: true,
      })
      .required({ id: true })
  )
  .errors({ NOT_FOUND: {} })
  .effect(function* updateHandler({ context, input }) {
    return yield* Effect.andThen(Connections, (connections) =>
      connections.update(context.user.id, input)
    )
  })
