import { Effect } from 'effect'

import { logMiddleware, orpc } from '~/orpc'

import { Users } from '../users'

export const userCount = orpc
  .use(logMiddleware)
  .effect(function* userCountHandler() {
    return yield* Effect.andThen(Users, (users) => users.getPublicCount)
  })
