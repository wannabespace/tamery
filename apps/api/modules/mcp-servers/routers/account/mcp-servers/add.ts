import { Effect, Schema } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { McpServers } from '../../../mcp-servers'

const text = (max: number) =>
  Schema.Trim.check(Schema.isNonEmpty(), Schema.isMaxLength(max))

const isHttpUrl = (value: string) => {
  const url = URL.parse(value)
  return (
    (url?.protocol === 'https:' || url?.protocol === 'http:') &&
    !url.username &&
    !url.password
  )
}

export const add = orpc
  .use(authMiddleware)
  .input(
    Schema.Struct({
      headers: Schema.Array(
        Schema.Struct({
          name: Schema.Trim.check(
            Schema.isPattern(/^[!#$%&'*+.^`|~\w-]+$/u),
            Schema.isMaxLength(100)
          ),
          value: text(4000),
        })
      ).check(Schema.isMaxLength(10)),
      name: text(60),
      url: text(500).check(Schema.makeFilter(isHttpUrl)),
    })
  )
  .errors({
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
    if (!added) {
      return yield* Effect.fail(errors.CONFLICT())
    }
    return added
  })
