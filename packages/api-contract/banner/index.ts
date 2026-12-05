import { RpcGroup } from 'effect/rpc'

import { RequestLog } from '../middleware'
import { GetBanner } from './get-banner'

export const BannerRpcs = RpcGroup.make(GetBanner).middleware(RequestLog)
