import { Effect, Schema } from 'effect'

import { Connections } from '~/modules/connections/connections'
import { authMiddleware, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ id: Schema.String.check(Schema.isUUID(7)) }))
  .errors({ FORBIDDEN: {} })
  .effect(function* removeHandler({ context, input }) {
    yield* Effect.andThen(Connections, (connections) =>
      connections.remove(context.user.id, input.id)
    )
  })
