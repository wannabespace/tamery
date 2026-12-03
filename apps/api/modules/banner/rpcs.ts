import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'

import { LogPayload, OptionalAuth, RequestLog } from '../../rpc/middleware'

export const GetBanner = Rpc.make('GetBanner', {
  success: Schema.mutable(
    Schema.Array(
      Schema.Struct({
        dismissible: Schema.Boolean,
        text: Schema.String,
        type: Schema.Literals(['info', 'warning', 'error', 'success']),
      })
    )
  ),
})
  .middleware(OptionalAuth)
  .annotate(LogPayload, true)

export const BannerRpcs = RpcGroup.make(GetBanner).middleware(RequestLog)
