import { banner } from './routers/banner'
import { BannerRpcs } from './rpcs'

export const bannerHandlers = BannerRpcs.toLayer({ banner })
