import { TooManyRequests } from '@tamery/shared/errors/http'
import {
  McpServerNotPublic,
  McpServersFull,
} from '@tamery/shared/errors/mcp-servers'
import {
  MCP_HEADER_NAME,
  MCP_SERVER_NAME_CHARS,
} from '@tamery/shared/mcp-servers'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, RateLimit } from '../../../rpc/middleware'

const text = (max: number) =>
  Schema.Trim.check(Schema.isNonEmpty(), Schema.isMaxLength(max))

export const McpServerStatus = Schema.Literals([
  'ready',
  'sign-in',
  'unreachable',
])

export const McpServerRefresh = {
  authorizationUrl: Schema.NullOr(Schema.String),
  error: Schema.NullOr(Schema.String),
  status: McpServerStatus,
}

export const AddMcpServer = Rpc.make('AddMcpServer', {
  error: Schema.Union([McpServerNotPublic, McpServersFull, TooManyRequests]),
  payload: {
    headers: Schema.Array(
      Schema.Struct({
        name: Schema.Trim.check(
          Schema.isPattern(MCP_HEADER_NAME),
          Schema.isMaxLength(100)
        ),
        value: text(4000),
      })
    ).check(Schema.isMaxLength(10)),
    name: text(MCP_SERVER_NAME_CHARS),
    url: text(500),
  },
  success: Schema.Struct({
    ...McpServerRefresh,
    id: Schema.String,
    kind: Schema.Literal('added'),
  }),
})
  .middleware(Auth)
  .annotate(RateLimit, {
    by: 'user',
    key: 'mcp-servers-add',
    limit: 30,
    window: '1 hour',
  })
