import { Effect } from 'effect'

import { cacheMiddleware, orpc } from '~/orpc'

import { Releases } from '../releases'

export const releases = orpc
  .use(cacheMiddleware(60 * 60))
  .effect(function* releasesHandler() {
    return yield* Effect.andThen(Releases, (service) => service.list())
  })
