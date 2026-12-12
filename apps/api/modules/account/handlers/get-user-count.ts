import { AccountRpcs } from '@tamery/api-contract/account'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { Users } from '../users'

export const getUserCountHandler = AccountRpcs.toLayerHandler(
  'GetUserCount',
  Effect.gen(function* makeGetUserCount() {
    const users = yield* Users
    return () => users.getPublicCount.pipe(Db.orDie)
  })
)
