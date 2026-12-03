import { Effect } from 'effect'

import { AccountRpcs } from '../rpcs'
import { Users } from '../users'

// WARN(security): Unauthenticated: no passkey must answer the same as no account, or this reveals who signed up.
export const hasPasskeyHandler = AccountRpcs.toLayerHandler(
  'HasPasskey',
  Effect.gen(function* makeHasPasskey() {
    const users = yield* Users
    return ({ email }) => users.hasPasskey(email)
  })
)
