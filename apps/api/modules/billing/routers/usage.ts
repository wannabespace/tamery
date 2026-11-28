import { type } from 'arktype'
import { Effect } from 'effect'

import { orpc, permissionsMiddleware } from '~/orpc'

import { usage } from '../usage'

export const get = orpc.use(permissionsMiddleware).effect(function* getHandler({
  context,
}) {
  const [filters, mcp] = yield* Effect.all(
    [usage.get(context, 'filters'), usage.get(context, 'mcp')],
    { concurrency: 'unbounded' }
  )
  return { filters, mcp }
})

export const record = orpc
  .use(permissionsMiddleware)
  .input(type({ feature: "'mcp'" }))
  .effect(function* recordHandler({ context, input }) {
    return yield* usage.record(context, input.feature)
  })
