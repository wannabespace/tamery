import { Effect, Schema } from 'effect'

import { McpServers } from '~/modules/mcp-servers/mcp-servers'
import { authMiddleware, orpc, rateLimitMiddleware } from '~/orpc'

export const connect = orpc
  .use(authMiddleware)
  .use(
    rateLimitMiddleware({
      key: (context) => context.user.id,
      limit: 60,
      prefix: 'mcp-servers-connect:',
      window: '1 hour',
    })
  )
  .input(Schema.Struct({ id: Schema.String.check(Schema.isUUID(7)) }))
  .effect(function* connectHandler({ context, input }) {
    return yield* Effect.andThen(McpServers, (mcpServers) =>
      mcpServers.connect(context.user.id, input.id)
    )
  })
