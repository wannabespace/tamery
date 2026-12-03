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
import { Rpc, RpcGroup } from 'effect/rpc'

import { Auth, RequestLog, RateLimit } from '../../rpc/middleware'

const text = (max: number) =>
  Schema.Trim.check(Schema.isNonEmpty(), Schema.isMaxLength(max))

const ServerId = Schema.String.check(Schema.isUUID(7))

const McpServerStatus = Schema.Literals(['ready', 'sign-in', 'unreachable'])

const McpServerRefresh = {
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

export const ListMcpServers = Rpc.make('ListMcpServers', {
  success: Schema.mutable(
    Schema.Array(
      Schema.Struct({
        createdAt: Schema.Date,
        enabled: Schema.Boolean,
        headers: Schema.Array(Schema.String),
        host: Schema.String,
        id: Schema.String,
        name: Schema.String,
        status: Schema.NullOr(McpServerStatus),
        tools: Schema.Array(
          Schema.Struct({ name: Schema.String, title: Schema.String })
        ),
      })
    )
  ),
}).middleware(Auth)

export const RemoveMcpServer = Rpc.make('RemoveMcpServer', {
  payload: { id: ServerId },
}).middleware(Auth)

export const SetMcpServerEnabled = Rpc.make('SetMcpServerEnabled', {
  payload: { enabled: Schema.Boolean, id: ServerId },
}).middleware(Auth)

export const McpServersRpcs = RpcGroup.make(
  AddMcpServer,
  ConnectMcpServer,
  ListMcpServers,
  RemoveMcpServer,
  SetMcpServerEnabled
).middleware(RequestLog)
