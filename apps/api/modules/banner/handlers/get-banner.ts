import { Effect } from 'effect'

import { MaybeSession, RequestInfo } from '~/rpc/context'

import { Banner } from '../banner'
import { BannerRpcs } from '../rpcs'

export const getBannerHandler = BannerRpcs.toLayerHandler(
  'GetBanner',
  Effect.gen(function* makeGetBanner() {
    const banner = yield* Banner
    return () =>
      Effect.gen(function* getBanner() {
        const { user } = yield* MaybeSession
        const { isAppOutdated } = yield* RequestInfo
        return yield* banner.get({ isAppOutdated, userId: user?.id ?? null })
      })
  })
)
