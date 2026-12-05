import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { LogPayload, Permissions } from '../middleware'
import { UsageQuota } from './schemas'

export const GetUsage = makeRpc('GetUsage', {
  success: Schema.Struct({
    complete: UsageQuota,
    filters: UsageQuota,
    mcp: UsageQuota,
  }),
})
  .middleware(Permissions)
  .annotate(LogPayload, true)
