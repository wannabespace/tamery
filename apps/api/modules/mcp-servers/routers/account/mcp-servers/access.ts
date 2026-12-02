import { Effect } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { McpServers } from '../../../mcp-servers'

export const access = orpc.use(authMiddleware).effect(function* accessHandler({
  context,
}) {
  return yield* Effect.andThen(McpServers, (mcpServers) =>
    mcpServers.access(context.user.id)
  )
})
