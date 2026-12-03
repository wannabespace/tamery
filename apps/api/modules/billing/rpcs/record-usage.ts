import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { LogPayload, Permissions } from '../../../rpc/middleware'
import { UsageQuota } from './schemas'

export const RecordUsage = Rpc.make('RecordUsage', {
  payload: { feature: Schema.Literal('mcp') },
  success: UsageQuota,
})
  .middleware(Permissions)
  .annotate(LogPayload, true)
