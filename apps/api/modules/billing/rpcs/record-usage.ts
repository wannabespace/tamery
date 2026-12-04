import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { LogPayload, Permissions } from '../../../rpc/middleware'
import { UsageQuota } from './schemas'

export const RecordUsage = Rpc.make('RecordUsage', {
  defect: RpcDefect,
  payload: { feature: Schema.Literal('mcp') },
  success: UsageQuota,
})
  .middleware(Permissions)
  .annotate(LogPayload, true)
