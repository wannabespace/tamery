import { Effect } from 'effect'

import { logMiddleware, orpc } from '~/orpc'

import { Releases } from '../releases'

export const releases = orpc
  .use(logMiddleware)
  .effect(function* releasesHandler() {
    return yield* Effect.andThen(Releases, (service) => service.list)
  })
