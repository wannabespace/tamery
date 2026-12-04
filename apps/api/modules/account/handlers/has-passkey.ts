import { Effect } from 'effect'

import { AccountRpcs } from '../rpcs'
import { Users } from '../users'

export const hasPasskeyHandler = AccountRpcs.toLayerHandler(
  'HasPasskey',
  Effect.gen(function* makeHasPasskey() {
    const users = yield* Users
    return ({ email }) => users.hasPasskey(email)
  })
)
