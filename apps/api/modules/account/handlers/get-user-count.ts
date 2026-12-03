import { Effect } from 'effect'

import { AccountRpcs } from '../rpcs'
import { Users } from '../users'

export const getUserCountHandler = AccountRpcs.toLayerHandler(
  'GetUserCount',
  Effect.gen(function* makeGetUserCount() {
    const users = yield* Users
    return () => users.getPublicCount
  })
)
