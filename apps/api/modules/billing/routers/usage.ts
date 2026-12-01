import { Effect, Schema } from 'effect'

import { aiPermissionsMiddleware, orpc, permissionsMiddleware } from '~/orpc'

import { Usage } from '../usage'

export const get = orpc
  .use(aiPermissionsMiddleware)
  .effect(function* getHandler({ context }) {
    const usage = yield* Usage
    const [filters, mcp, chat] = yield* Effect.all(
      [
        usage.get(context.user.id, 'filters'),
        usage.get(context.user.id, 'mcp'),
        usage.freeChat(context),
      ],
      { concurrency: 'unbounded' }
    )
    return { chat, filters, mcp }
  })

export const record = orpc
  .use(permissionsMiddleware)
  .input(Schema.Struct({ feature: Schema.Literal('mcp') }))
  .effect(function* recordHandler({ context, input }) {
    return yield* Effect.andThen(Usage, (usage) =>
      usage.record(context.user.id, input.feature)
    )
  })
