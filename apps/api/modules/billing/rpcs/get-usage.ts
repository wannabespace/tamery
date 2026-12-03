import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { LogPayload, Permissions } from '../../../rpc/middleware'

export const UsageQuota = Schema.NullOr(
  Schema.Struct({
    max: Schema.Number,
    resetAt: Schema.Date,
    used: Schema.Number,
  })
)

export const GetUsage = Rpc.make('GetUsage', {
  success: Schema.Struct({
    complete: UsageQuota,
    filters: UsageQuota,
    mcp: UsageQuota,
  }),
})
  .middleware(Permissions)
  .annotate(LogPayload, true)
