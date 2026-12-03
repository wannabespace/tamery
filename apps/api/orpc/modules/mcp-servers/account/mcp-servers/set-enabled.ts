import { Effect, Schema } from 'effect'

import { McpServers } from '~/modules/mcp-servers/mcp-servers'
import { authMiddleware, orpc } from '~/orpc'

export const setEnabled = orpc
  .use(authMiddleware)
  .input(
    Schema.Struct({
      enabled: Schema.Boolean,
      id: Schema.String.check(Schema.isUUID(7)),
    })
  )
  .effect(function* setEnabledHandler({ context, input }) {
    yield* Effect.andThen(McpServers, (mcpServers) =>
      mcpServers.setEnabled(context.user.id, input.id, input.enabled)
    )
  })
