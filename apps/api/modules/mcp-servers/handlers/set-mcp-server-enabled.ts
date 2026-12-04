import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { McpServers } from '../mcp-servers'
import { McpServersRpcs } from '../rpcs'

export const setMcpServerEnabledHandler = McpServersRpcs.toLayerHandler(
  'SetMcpServerEnabled',
  Effect.gen(function* makeSetMcpServerEnabled() {
    const mcpServers = yield* McpServers
    return ({ enabled, id }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        Effect.asVoid(mcpServers.setEnabled(user.id, id, enabled))
      )
  })
)
