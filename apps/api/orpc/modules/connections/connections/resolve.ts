import { Effect, Schema } from 'effect'

import { Connections } from '~/modules/connections/connections'
import { authMiddleware, orpc } from '~/orpc'

export const resolve = orpc
  .use(authMiddleware)
  .input(
    Schema.Struct({
      id: Schema.String.check(Schema.isUUID(7)),
      version: Schema.optionalKey(Schema.Date),
    })
  )
  .effect(function* resolveHandler({ context, input }) {
    return yield* Effect.andThen(Connections, (connections) =>
      connections.resolve(context.user.id, input)
    )
  })
