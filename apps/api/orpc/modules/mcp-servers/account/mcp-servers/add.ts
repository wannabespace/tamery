import {
  MCP_HEADER_NAME,
  MCP_SERVER_NAME_CHARS,
} from '@tamery/shared/mcp-servers'
import { Effect, Schema } from 'effect'

import { McpServers } from '~/modules/mcp-servers/mcp-servers'
import { authMiddleware, orpc, rateLimitMiddleware } from '~/orpc'

const text = (max: number) =>
  Schema.Trim.check(Schema.isNonEmpty(), Schema.isMaxLength(max))

export const add = orpc
  .use(authMiddleware)
  .use(
    rateLimitMiddleware({
      key: (context) => context.user.id,
      limit: 30,
      prefix: 'mcp-servers-add:',
      window: '1 hour',
    })
  )
  .input(
    Schema.Struct({
      headers: Schema.Array(
        Schema.Struct({
          name: Schema.Trim.check(
            Schema.isPattern(MCP_HEADER_NAME),
            Schema.isMaxLength(100)
          ),
          value: text(4000),
        })
      ).check(Schema.isMaxLength(10)),
      name: text(MCP_SERVER_NAME_CHARS),
      url: text(500),
    })
  )
  .errors({
    BAD_REQUEST: {
      message:
        "Tamery's servers reach only a public HTTPS address. Add a server on your computer in the desktop app.",
    },
    CONFLICT: {
      message:
        'Your list holds as many MCP servers as it can. Remove one first.',
    },
  })
  .effect(function* addHandler({ context, errors, input }) {
    const added = yield* Effect.andThen(McpServers, (mcpServers) =>
      mcpServers.add(context.user.id, {
        headers: [...input.headers],
        name: input.name,
        url: input.url,
      })
    )
    if (added.kind === 'private') {
      return yield* Effect.fail(errors.BAD_REQUEST())
    }
    if (added.kind === 'full') {
      return yield* Effect.fail(errors.CONFLICT())
    }
    return added
  })
