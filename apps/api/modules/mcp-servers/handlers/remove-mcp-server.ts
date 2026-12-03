import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { McpServers } from '../mcp-servers'
import { McpServersRpcs } from '../rpcs'

export const removeMcpServerHandler = McpServersRpcs.toLayerHandler(
  'RemoveMcpServer',
  Effect.gen(function* makeRemoveMcpServer() {
    const mcpServers = yield* McpServers
    return ({ id }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        Effect.asVoid(mcpServers.remove(user.id, id))
      )
  })
)
