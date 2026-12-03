import { CLIENT_IP_HEADER } from '@tamery/shared/constants'
import { Effect } from 'effect'
import { z } from 'zod'

import { orpc, keyedRateLimitMiddleware } from '~/orpc'

import { Users } from '../users'

// WARN(security): Unauthenticated: no passkey must answer the same as no account, or this reveals who signed up.
export const hasPasskey = orpc
  .use(
    keyedRateLimitMiddleware({
      key: (context) => context.headers.get(CLIENT_IP_HEADER) ?? 'unknown',
      limit: 20,
      prefix: 'has-passkey:',
      window: '1 hour',
    })
  )
  .input(z.object({ email: z.email().max(254) }))
  .effect(function* hasPasskeyHandler({ input }) {
    return yield* Effect.andThen(Users, (users) =>
      users.hasPasskey(input.email)
    )
  })
