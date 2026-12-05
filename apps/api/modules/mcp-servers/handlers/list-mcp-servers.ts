import { CurrentSession } from '@tamery/api-contract/context'
import { McpServersRpcs } from '@tamery/api-contract/mcp-servers'
import { Effect } from 'effect'

import { McpServers } from '../mcp-servers'

export const listMcpServersHandler = McpServersRpcs.toLayerHandler(
  'ListMcpServers',
  Effect.gen(function* makeListMcpServers() {
    const mcpServers = yield* McpServers
    return () =>
      Effect.andThen(CurrentSession, ({ user }) => mcpServers.list(user.id))
  })
)
