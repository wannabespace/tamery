import { Layer } from 'effect'

import { getBannerHandler } from './get-banner'

export const bannerHandlers = Layer.mergeAll(getBannerHandler)
