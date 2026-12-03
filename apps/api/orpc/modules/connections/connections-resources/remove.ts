import { Effect, Schema } from 'effect'

import { ConnectionResources } from '~/modules/connections/resources'
import { authMiddleware, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ id: Schema.String.check(Schema.isUUID(7)) }))
  .effect(function* removeHandler({ context, input }) {
    yield* Effect.andThen(ConnectionResources, (resources) =>
      resources.remove(context.user.id, input.id)
    )
  })
