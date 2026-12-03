import { Effect, Schema } from 'effect'

import { Connections } from '~/modules/connections/connections'
import { authMiddleware, orpc } from '~/orpc'

export const move = orpc
  .use(authMiddleware)
  .input(
    Schema.Struct({
      id: Schema.String.check(Schema.isUUID(7)),
      workspaceId: Schema.String.check(Schema.isUUID(7)),
    })
  )
  .errors({ FORBIDDEN: {}, NOT_FOUND: {} })
  .effect(function* moveHandler({ context, input }) {
    yield* Effect.andThen(Connections, (connections) =>
      connections.move(context.user.id, input)
    )
  })
