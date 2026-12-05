import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, RateLimit, UserRateLimit } from '../../../rpc/middleware'
import { McpServerRefresh } from './schemas'

export const ConnectMcpServer = Rpc.make('ConnectMcpServer', {
  defect: RpcDefect,
  payload: { id: Uuid7 },
  success: Schema.NullOr(Schema.Struct(McpServerRefresh)),
})
  .middleware(UserRateLimit)
  .middleware(Auth)
  .annotate(RateLimit, {
    key: 'mcp-servers-connect',
    limit: 60,
    window: '1 hour',
  })
