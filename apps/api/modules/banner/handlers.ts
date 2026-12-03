import { Effect } from 'effect'

import { MaybeSession, RequestInfo } from '~/rpc/context'

import { Banner } from './banner'
import { BannerRpcs } from './rpcs'

export const bannerHandlers = BannerRpcs.toLayer(
  Effect.gen(function* makeBannerHandlers() {
    const banner = yield* Banner

    return BannerRpcs.of({
      GetBanner: () =>
        Effect.gen(function* getBanner() {
          const { user } = yield* MaybeSession
          const { isAppOutdated } = yield* RequestInfo
          return yield* banner.get({ isAppOutdated, userId: user?.id ?? null })
        }),
    })
  })
)
