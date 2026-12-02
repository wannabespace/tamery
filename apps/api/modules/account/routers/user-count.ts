import { Effect } from 'effect'

import { Users } from '../users'

export const userCount = Effect.fn(function* userCount() {
  return yield* Effect.andThen(Users, (users) => users.getPublicCount)
})
