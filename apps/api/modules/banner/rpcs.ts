import { Output } from '@tamery/shared/rpc'
import type { Handled } from '@tamery/shared/rpc'
import { Rpc, RpcGroup } from 'effect/rpc'

import { OptionalAuth, RequestLog } from '../../rpc/middleware'
import type { banner } from './routers/banner'

export const BannerRpcs = RpcGroup.make(
  Rpc.make('banner', {
    success: Output<Handled<typeof banner>>(),
  }).middleware(OptionalAuth)
).middleware(RequestLog)
