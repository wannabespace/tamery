import { Effect, Schema } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { McpServers } from '../../../mcp-servers'

export const remove = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ id: Schema.String.check(Schema.isUUID(7)) }))
  .effect(function* removeHandler({ context, input }) {
    yield* Effect.andThen(McpServers, (mcpServers) =>
      mcpServers.remove(context.user.id, input.id)
    )
  })
