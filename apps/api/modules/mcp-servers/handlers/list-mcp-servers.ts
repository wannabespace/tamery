import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { McpServers } from '../mcp-servers'
import { McpServersRpcs } from '../rpcs'

export const listMcpServersHandler = McpServersRpcs.toLayerHandler(
  'ListMcpServers',
  Effect.gen(function* makeListMcpServers() {
    const mcpServers = yield* McpServers
    return () =>
      Effect.andThen(CurrentSession, ({ user }) => mcpServers.list(user.id))
  })
)
