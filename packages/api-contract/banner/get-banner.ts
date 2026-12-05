import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { LogPayload, OptionalAuth } from '../middleware'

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
