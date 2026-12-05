import { BillingRpcs } from '@tamery/api-contract/billing'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Usage } from '../usage'

export const getUsageHandler = BillingRpcs.toLayerHandler(
  'GetUsage',
  Effect.gen(function* makeGetUsage() {
    const usage = yield* Usage
    return () =>
      Effect.gen(function* getUsage() {
        const { user } = yield* CurrentSession
        const [complete, filters, mcp] = yield* Effect.all(
          [
            usage.get(user.id, 'complete'),
            usage.get(user.id, 'filters'),
            usage.get(user.id, 'mcp'),
          ],
          { concurrency: 'unbounded' }
        )
        return { complete, filters, mcp }
      })
  })
)
