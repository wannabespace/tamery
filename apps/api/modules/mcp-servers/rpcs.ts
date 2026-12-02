import { TooManyRequests } from '@tamery/shared/errors/http'
import {
  McpServerNotPublic,
  McpServersFull,
} from '@tamery/shared/errors/mcp-servers'
import {
  MCP_HEADER_NAME,
  MCP_SERVER_NAME_CHARS,
} from '@tamery/shared/mcp-servers'
import { Output } from '@tamery/shared/rpc'
import type { Handled } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'

import { Auth, RequestLog } from '../../rpc/middleware'
import type { mcpServers } from './routers/account/mcp-servers'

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

export const McpServersRpcs = RpcGroup.make(
  Rpc.make('account.mcpServers.add', {
    error: Schema.Union([McpServerNotPublic, McpServersFull, TooManyRequests]),
    payload: McpServersAddPayload,
    success: Output<Handled<typeof mcpServers.add>>(),
  }).middleware(Auth),
  Rpc.make('account.mcpServers.connect', {
    error: TooManyRequests,
    payload: McpServersIdPayload,
    success: Output<Handled<typeof mcpServers.connect>>(),
  }).middleware(Auth),
  Rpc.make('account.mcpServers.list', {
    success: Output<Handled<typeof mcpServers.list>>(),
  }).middleware(Auth),
  Rpc.make('account.mcpServers.remove', {
    payload: McpServersIdPayload,
    success: Output<Handled<typeof mcpServers.remove>>(),
  }).middleware(Auth),
  Rpc.make('account.mcpServers.setEnabled', {
    payload: McpServersSetEnabledPayload,
    success: Output<Handled<typeof mcpServers.setEnabled>>(),
  }).middleware(Auth)
).middleware(RequestLog)
