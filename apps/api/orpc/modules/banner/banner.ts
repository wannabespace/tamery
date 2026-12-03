import { BannerRpcs } from '~/modules/banner/rpcs'
import { legacyCall, optionalAuthMiddleware, orpc } from '~/orpc'

export const banner = orpc
  .use(optionalAuthMiddleware)
  .effect(function* bannerHandler() {
    const handler = yield* BannerRpcs.accessHandler('GetBanner')
    return yield* handler(undefined, legacyCall)
  })
