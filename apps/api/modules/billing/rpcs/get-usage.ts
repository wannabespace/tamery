import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { LogPayload, Permissions } from '../../../rpc/middleware'
import { UsageQuota } from './schemas'

export const GetUsage = Rpc.make('GetUsage', {
  defect: RpcDefect,
  success: Schema.Struct({
    complete: UsageQuota,
    filters: UsageQuota,
    mcp: UsageQuota,
  }),
})
  .middleware(Permissions)
  .annotate(LogPayload, true)
