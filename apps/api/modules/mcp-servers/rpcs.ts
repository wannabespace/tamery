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

import { Auth, RequestLog } from '../../rpc/middleware'

const text = (max: number) =>
  Schema.Trim.check(Schema.isNonEmpty(), Schema.isMaxLength(max))

const ServerId = Schema.String.check(Schema.isUUID(7))

export const McpServersAddPayload = Schema.Struct({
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
})

export const McpServersIdPayload = Schema.Struct({ id: ServerId })

export const McpServersSetEnabledPayload = Schema.Struct({
  enabled: Schema.Boolean,
  id: ServerId,
})

const McpServerRefresh = {
  authorizationUrl: Schema.NullOr(Schema.String),
  error: Schema.NullOr(Schema.String),
  status: Schema.Literals(['ready', 'sign-in', 'unreachable']),
}

export const McpServer = Schema.Struct({
  createdAt: Schema.Date,
  enabled: Schema.Boolean,
  headers: Schema.Array(Schema.String),
  host: Schema.String,
  id: Schema.String,
  name: Schema.String,
  status: Schema.NullOr(McpServerRefresh.status),
  tools: Schema.Array(
    Schema.Struct({ name: Schema.String, title: Schema.String })
  ),
})

export const McpServersRpcs = RpcGroup.make(
  Rpc.make('account.mcpServers.add', {
    error: Schema.Union([McpServerNotPublic, McpServersFull, TooManyRequests]),
    payload: McpServersAddPayload,
    success: Schema.Struct({
      ...McpServerRefresh,
      id: Schema.String,
      kind: Schema.Literal('added'),
    }),
  }).middleware(Auth),
  Rpc.make('account.mcpServers.connect', {
    error: TooManyRequests,
    payload: McpServersIdPayload,
    success: Schema.NullOr(Schema.Struct(McpServerRefresh)),
  }).middleware(Auth),
  Rpc.make('account.mcpServers.list', {
    success: Schema.mutable(Schema.Array(McpServer)),
  }).middleware(Auth),
  Rpc.make('account.mcpServers.remove', {
    payload: McpServersIdPayload,
  }).middleware(Auth),
  Rpc.make('account.mcpServers.setEnabled', {
    payload: McpServersSetEnabledPayload,
  }).middleware(Auth)
).middleware(RequestLog)
