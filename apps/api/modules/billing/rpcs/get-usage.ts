import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { LogPayload, Permissions } from '../../../rpc/middleware'
import { UsageQuota } from './schemas'

export const GetUsage = Rpc.make('GetUsage', {
  success: Schema.Struct({
    complete: UsageQuota,
    filters: UsageQuota,
    mcp: UsageQuota,
  }),
})
  .middleware(Permissions)
  .annotate(LogPayload, true)
