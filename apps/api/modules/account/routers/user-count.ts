import { Effect } from 'effect'

import { cacheMiddleware, orpc } from '~/orpc'

import { Users } from '../users'

export const userCount = orpc
  .use(cacheMiddleware(60 * 60))
  .effect(function* userCountHandler() {
    return yield* Effect.andThen(Users, (users) => users.getPublicCount())
  })
