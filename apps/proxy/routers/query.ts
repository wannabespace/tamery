import { queryHandlers } from '@tamery/query-proxy'
import { Effect } from 'effect'

import { assertReachable } from '~/public-host'
import { authenticate, resolveConnection } from '~/session'

export const query = queryHandlers({
  connection: Effect.fn(function* resolveQueryConnection(input) {
    if ('connectionString' in input) {
      const ownerId = yield* authenticate()
      yield* assertReachable(input.connectionString)
      return { connectionString: input.connectionString, ownerId }
    }
    const { connectionString, userId } = yield* resolveConnection(
      'connectionId' in input
        ? { connectionId: input.connectionId }
        : { resourceId: input.resourceId }
    )
    yield* assertReachable(connectionString)
    return { connectionString, ownerId: userId }
  }),
  owner: authenticate(),
})
