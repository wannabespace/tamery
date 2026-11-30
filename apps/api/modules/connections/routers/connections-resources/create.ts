import { connectionsResourcesInsertSchema } from '@tamery/db/schema'
import { Effect } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { ConnectionResources } from '../../resources'

export const create = orpc
  .use(authMiddleware)
  .input(connectionsResourcesInsertSchema.omit({ updatedAt: true }))
  .errors({ NOT_FOUND: {} })
  .effect(function* createHandler({ context, input }) {
    return yield* Effect.andThen(ConnectionResources, (resources) =>
      resources.create(context.user.id, input)
    )
  })
