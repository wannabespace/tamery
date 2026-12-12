import { AccountRpcs } from '@tamery/api-contract/account'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { Users } from '../users'

export const hasPasskeyHandler = AccountRpcs.toLayerHandler(
  'HasPasskey',
  Effect.gen(function* makeHasPasskey() {
    const users = yield* Users
    return ({ email }) => users.hasPasskey(email).pipe(Db.orDie)
  })
)
