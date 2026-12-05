import { Schema } from 'effect'

import { LogPayload, Permissions } from '../middleware'
import { makeRpc } from '../rpc'
import { UsageQuota } from './schemas'

export const RecordUsage = makeRpc('RecordUsage', {
  payload: { feature: Schema.Literal('mcp') },
  success: UsageQuota,
})
  .middleware(Permissions)
  .annotate(LogPayload, true)
