import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { LogPayload } from '../middleware'

export const GetUserCount = makeRpc('GetUserCount', {
  success: Schema.Number,
}).annotate(LogPayload, true)
