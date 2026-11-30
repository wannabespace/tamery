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
  .effect(function* updateHandler({ context, errors, input }) {
    const resources = yield* ConnectionResources
    if (!(yield* resources.update(context.user.id, input))) {
      return yield* Effect.fail(
        errors.NOT_FOUND({
          message: 'Connection resource not found after update',
        })
      )
    }
  })
