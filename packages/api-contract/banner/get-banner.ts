import { Schema } from 'effect'

import { LogPayload, OptionalAuth } from '../middleware'
import { makeRpc } from '../rpc'

export const GetBanner = makeRpc('GetBanner', {
  success: Schema.Array(
    Schema.Struct({
      dismissible: Schema.Boolean,
      text: Schema.String,
      type: Schema.Literals(['info', 'warning', 'error', 'success']),
    })
  ),
})
  .middleware(OptionalAuth)
  .annotate(LogPayload, true)
