import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { LogPayload } from '../middleware'

export const GetUserCount = makeRpc('GetUserCount', {
  success: Schema.Number,
})
  .annotate(LogPayload, true)
  .annotate(Rpc.TracingEnabled, 'none')
