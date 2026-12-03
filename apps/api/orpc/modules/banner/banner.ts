import { Effect } from 'effect'

import { Banner, bannerItems } from '~/modules/banner/banner'
import { optionalAuthMiddleware, orpc } from '~/orpc'

export const banner = orpc
  .use(optionalAuthMiddleware)
  .output(bannerItems)
  .effect(function* bannerHandler({ context }) {
    return yield* Effect.andThen(Banner, (service) =>
      service.get({
        isAppOutdated: context.isAppOutdated,
        userId: context.user?.id ?? null,
      })
    )
  })
