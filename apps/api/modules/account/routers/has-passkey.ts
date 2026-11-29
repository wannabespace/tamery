import { ratelimit } from '@orpc/ratelimit'
import { RedisRateLimiter } from '@orpc/ratelimit/redis'
import { CLIENT_IP_HEADER } from '@tamery/shared/constants'
import { Effect, Schema } from 'effect'

import { emailAddress } from '~/lib/email-address'
import { redis } from '~/lib/redis'
import { orpc } from '~/orpc'

import { Users } from '../users'

const limiter = new RedisRateLimiter(redis, {
  maxRequests: 20,
  prefix: 'has-passkey:',
  window: 60 * 60 * 1000,
})

// WARN: Unauthenticated: no passkey must answer the same as no account, or this reveals who signed up.
export const hasPasskey = orpc
  .use(
    ratelimit({
      key: ({ context }) => context.headers.get(CLIENT_IP_HEADER) ?? 'unknown',
      limiter,
    })
  )
  .input(Schema.Struct({ email: emailAddress }))
  .effect(function* hasPasskeyHandler({ input }) {
    return yield* Effect.andThen(Users, (users) =>
      users.hasPasskey(input.email)
    )
  })
