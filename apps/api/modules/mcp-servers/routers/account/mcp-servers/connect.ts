import { Effect, Schema } from 'effect'

import { authMiddleware, orpc, keyedRateLimitMiddleware } from '~/orpc'

import { McpServers } from '../../../mcp-servers'

export const connect = orpc
  .use(authMiddleware)
  .use(
    keyedRateLimitMiddleware({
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
