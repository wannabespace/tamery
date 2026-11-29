import { createQueryRouter } from '@tamery/query-proxy'
import { Effect } from 'effect'

import { authenticate, orpc, originMiddleware, resolveConnection } from '~/orpc'
import { assertReachable } from '~/public-host'

export const query = createQueryRouter(orpc.use(originMiddleware), {
  connection: (input, context) =>
    Effect.gen(function* resolveQueryConnection() {
      if ('connectionString' in input) {
        const ownerId = yield* authenticate(context)
        yield* assertReachable(input.connectionString)
        return { connectionString: input.connectionString, ownerId }
      }

      const { connectionString, userId } = yield* resolveConnection(
        context,
        'connectionId' in input
          ? { connectionId: input.connectionId }
          : { resourceId: input.resourceId }
      )
      yield* assertReachable(connectionString)
      return { connectionString, ownerId: userId }
    }),
  owner: authenticate,
})
