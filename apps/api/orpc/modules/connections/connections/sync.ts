import { Effect, Schema } from 'effect'

import { Connections } from '~/modules/connections/connections'
import { connectionsOutput } from '~/modules/connections/publishers'
import { authMiddleware, orpc } from '~/orpc'

export const sync = orpc
  .use(authMiddleware)
  .input(
    Schema.Array(
      Schema.Struct({
        id: Schema.String.check(Schema.isUUID(7)),
        updatedAt: Schema.Date,
      })
    )
  )
  .output(connectionsOutput.array())
  .effect(function* syncHandler({ context, input }) {
    return yield* Effect.andThen(Connections, (connections) =>
      connections.sync(context.user.id, input)
    )
  })
