import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { McpServers } from '../mcp-servers'
import { McpServersRpcs } from '../rpcs'

export const connectMcpServerHandler = McpServersRpcs.toLayerHandler(
  'ConnectMcpServer',
  Effect.gen(function* makeConnectMcpServer() {
    const mcpServers = yield* McpServers
    return ({ id }) =>
      Effect.gen(function* connect() {
        const { user } = yield* CurrentSession
        return yield* mcpServers.connect(user.id, id)
      })
  })
)
