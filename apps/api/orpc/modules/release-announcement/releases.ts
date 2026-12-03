import { Effect } from 'effect'

import { Releases } from '~/modules/release-announcement/releases'
import { logMiddleware, orpc } from '~/orpc'

export const releases = orpc
  .use(logMiddleware)
  .effect(function* releasesHandler() {
    return yield* Effect.andThen(Releases, (service) => service.list)
  })
