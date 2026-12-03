import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'

import { LogPayload } from '~/rpc/middleware'

import { OptionalAuth, RequestLog } from '../../rpc/middleware'

export const BannerItems = Schema.mutable(
  Schema.Array(
    Schema.Struct({
      dismissible: Schema.Boolean,
      text: Schema.String,
      type: Schema.Literals(['info', 'warning', 'error', 'success']),
    })
  )
)

export const BannerRpcs = RpcGroup.make(
  Rpc.make('GetBanner', {
    success: BannerItems,
  })
    .middleware(OptionalAuth)
    .annotate(LogPayload, true)
).middleware(RequestLog)
