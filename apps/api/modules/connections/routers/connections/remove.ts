import { Effect, Schema } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { Connections } from '../../connections'

export const remove = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ id: Schema.String.check(Schema.isUUID(7)) }))
  .errors({ FORBIDDEN: {} })
  .effect(function* removeHandler({ context, input }) {
    yield* Effect.andThen(Connections, (connections) =>
      connections.remove(context.user.id, input.id)
    )
  })
