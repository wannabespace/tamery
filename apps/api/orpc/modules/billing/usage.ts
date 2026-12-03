import { Effect, Schema } from 'effect'

import { Usage } from '~/modules/billing/usage'
import { orpc, permissionsMiddleware } from '~/orpc'

export const get = orpc.use(permissionsMiddleware).effect(function* getHandler({
  context,
}) {
  const usage = yield* Usage
  const [complete, filters, mcp] = yield* Effect.all(
    [
      usage.get(context.user.id, 'complete'),
      usage.get(context.user.id, 'filters'),
      usage.get(context.user.id, 'mcp'),
    ],
    { concurrency: 'unbounded' }
  )
  return { complete, filters, mcp }
})

export const record = orpc
  .use(permissionsMiddleware)
  .input(Schema.Struct({ feature: Schema.Literal('mcp') }))
  .effect(function* recordHandler({ context, input }) {
    return yield* Effect.andThen(Usage, (usage) =>
      usage.record(context.user.id, input.feature)
    )
  })
