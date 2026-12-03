import { Effect } from 'effect'

import { Users } from '~/modules/account/users'
import { logMiddleware, orpc } from '~/orpc'

export const userCount = orpc
  .use(logMiddleware)
  .effect(function* userCountHandler() {
    return yield* Effect.andThen(Users, (users) => users.getPublicCount)
  })
