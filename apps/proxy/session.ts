import { Effect } from 'effect'

import { ApiClient } from './api-client'
import { RequestInfo } from './rpc/context'

export const authenticate = Effect.fn(function* authenticate() {
  const info = yield* RequestInfo
  const api = yield* ApiClient
  const userId = yield* api.getSessionUserId(info.headers)
  info.log({ userId })
  return userId
})

export const resolveConnection = Effect.fn(function* resolveConnection(
  input: { connectionId: string } | { resourceId: string }
) {
  const info = yield* RequestInfo
  const api = yield* ApiClient
  // WARN(security): No `authenticate`, as the API refuses this call without a valid session and answers with the caller.
  const resolved = yield* api.resolveConnectionString(
    {
      authorization: info.headers.get('authorization'),
      cookie: info.headers.get('cookie'),
    },
    { ...input, withUserId: true }
  )
  if (typeof resolved === 'string') {
    return { connectionString: resolved, userId: yield* authenticate() }
  }
  info.log({ userId: resolved.userId })
  return resolved
})
