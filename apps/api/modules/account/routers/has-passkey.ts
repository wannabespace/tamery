import { Effect } from 'effect'

import { RequestInfo } from '~/rpc/context'
import { rateLimit } from '~/rpc/rate-limit'

import type { HasPasskeyPayload } from '../rpcs'
import { Users } from '../users'

// WARN(security): Unauthenticated: no passkey must answer the same as no account, or this reveals who signed up.
export const hasPasskey = Effect.fn(function* hasPasskey(
  input: typeof HasPasskeyPayload.Type
) {
  const { clientIp } = yield* RequestInfo
  yield* rateLimit({
    key: `has-passkey:${clientIp ?? 'unknown'}`,
    limit: 20,
    window: '1 hour',
  })
  return yield* Effect.andThen(Users, (users) => users.hasPasskey(input.email))
})
