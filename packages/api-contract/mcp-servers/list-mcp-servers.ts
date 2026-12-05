import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { McpServerStatus } from './schemas'

export const ListMcpServers = makeRpc('ListMcpServers', {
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
