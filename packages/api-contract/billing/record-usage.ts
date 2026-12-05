import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { LogPayload, Permissions } from '../middleware'
import { UsageQuota } from './schemas'

export const RecordUsage = makeRpc('RecordUsage', {
  payload: { feature: Schema.Literal('mcp') },
  success: UsageQuota,
})
  .middleware(Permissions)
  .annotate(LogPayload, true)
