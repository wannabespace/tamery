import { Effect, Schema } from 'effect'

import { resourcesOutput } from '~/modules/connections/publishers'
import { ConnectionResources } from '~/modules/connections/resources'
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
  .output(resourcesOutput.array())
  .effect(function* syncHandler({ context, input }) {
    return yield* Effect.andThen(ConnectionResources, (resources) =>
      resources.sync(context.user.id, input)
    )
  })
