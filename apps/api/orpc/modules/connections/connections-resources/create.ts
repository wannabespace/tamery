import { connectionsResourcesInsertSchema } from '@tamery/db/schema'
import { Effect } from 'effect'

import { ConnectionResources } from '~/modules/connections/resources'
import { authMiddleware, orpc } from '~/orpc'

export const create = orpc
  .use(authMiddleware)
  .input(connectionsResourcesInsertSchema.omit({ updatedAt: true }))
  .errors({ NOT_FOUND: {} })
  .effect(function* createHandler({ context, input }) {
    return yield* Effect.andThen(ConnectionResources, (resources) =>
      resources.create(context.user.id, input)
    )
  })
