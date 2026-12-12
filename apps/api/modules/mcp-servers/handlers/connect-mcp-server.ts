import { CurrentSession } from '@tamery/api-contract/context'
import { McpServersRpcs } from '@tamery/api-contract/mcp-servers'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { McpServers } from '../mcp-servers'

export const connectMcpServerHandler = McpServersRpcs.toLayerHandler(
  'ConnectMcpServer',
  Effect.gen(function* makeConnectMcpServer() {
    const mcpServers = yield* McpServers
    return ({ id }) =>
      Effect.gen(function* connect() {
        const { user } = yield* CurrentSession
        return yield* mcpServers.connect(user.id, id)
      }).pipe(Db.orDie)
  })
)
