import { TooManyRequests } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, RateLimit } from '../../../rpc/middleware'
import { McpServerRefresh } from './add-mcp-server'

export const ServerId = Schema.String.check(Schema.isUUID(7))

export const ConnectMcpServer = Rpc.make('ConnectMcpServer', {
  error: TooManyRequests,
  payload: { id: ServerId },
  success: Schema.NullOr(Schema.Struct(McpServerRefresh)),
})
  .middleware(Auth)
  .annotate(RateLimit, {
    by: 'user',
    key: 'mcp-servers-connect',
    limit: 60,
    window: '1 hour',
  })
