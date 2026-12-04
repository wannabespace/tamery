import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { LogPayload } from '../../../rpc/middleware'

export const GetUserCount = Rpc.make('GetUserCount', {
  defect: RpcDefect,
  success: Schema.Number,
}).annotate(LogPayload, true)
