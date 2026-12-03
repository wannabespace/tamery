import { TooManyRequests } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, RateLimit } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'
import { McpServerRefresh } from './schemas'

export const ConnectMcpServer = Rpc.make('ConnectMcpServer', {
  error: TooManyRequests,
  payload: { id: Uuid7 },
  success: Schema.NullOr(Schema.Struct(McpServerRefresh)),
})
  .middleware(Auth)
  .annotate(RateLimit, {
    by: 'user',
    key: 'mcp-servers-connect',
    limit: 60,
    window: '1 hour',
  })
