import { Effect } from 'effect'

import { McpServers } from '~/modules/mcp-servers/mcp-servers'
import { authMiddleware, orpc } from '~/orpc'

export const list = orpc.use(authMiddleware).effect(function* listHandler({
  context,
}) {
  return yield* Effect.andThen(McpServers, (mcpServers) =>
    mcpServers.list(context.user.id)
  )
})
