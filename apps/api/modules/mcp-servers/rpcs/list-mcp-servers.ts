import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { McpServerStatus } from './add-mcp-server'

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
