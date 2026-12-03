import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { LogPayload } from '../../../rpc/middleware'

export const GetUserCount = Rpc.make('GetUserCount', {
  success: Schema.Number,
}).annotate(LogPayload, true)
