import { Schema } from 'effect'

import { LogPayload } from '../middleware'
import { makeRpc } from '../rpc'

export const GetUserCount = makeRpc('GetUserCount', {
  success: Schema.Number,
}).annotate(LogPayload, true)
