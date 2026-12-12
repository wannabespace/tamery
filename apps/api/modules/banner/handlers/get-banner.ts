import { BannerRpcs } from '@tamery/api-contract/banner'
import { MaybeSession, RequestInfo } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { Banner } from '../banner'

export const getBannerHandler = BannerRpcs.toLayerHandler(
  'GetBanner',
  Effect.gen(function* makeGetBanner() {
    const banner = yield* Banner
    return () =>
      Effect.gen(function* getBanner() {
        const { user } = yield* MaybeSession
        const { isAppOutdated } = yield* RequestInfo
        return yield* banner.get({ isAppOutdated, userId: user?.id ?? null })
      }).pipe(Db.orDie)
  })
)
