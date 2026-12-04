import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { McpServerStatus } from './schemas'

export const ListMcpServers = Rpc.make('ListMcpServers', {
  defect: RpcDefect,
  success: Schema.Array(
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
  ),
}).middleware(Auth)
