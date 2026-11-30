import { connectionsResourcesUpdateSchema } from '@tamery/db/schema'
import { Effect } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { ConnectionResources } from '../../resources'

export const update = orpc
  .use(authMiddleware)
  .input(
    connectionsResourcesUpdateSchema
      .omit({ connectionId: true, createdAt: true, updatedAt: true })
      .required({ id: true })
  )
  .errors({ NOT_FOUND: {} })
  .effect(function* updateHandler({ context, input }) {
    yield* Effect.andThen(ConnectionResources, (resources) =>
      resources.update(context.user.id, input)
    )
  })
