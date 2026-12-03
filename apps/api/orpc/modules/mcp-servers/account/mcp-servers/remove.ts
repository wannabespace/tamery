import { Effect, Schema } from 'effect'

import { McpServers } from '~/modules/mcp-servers/mcp-servers'
import { authMiddleware, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ id: Schema.String.check(Schema.isUUID(7)) }))
  .effect(function* removeHandler({ context, input }) {
    yield* Effect.andThen(McpServers, (mcpServers) =>
      mcpServers.remove(context.user.id, input.id)
    )
  })
