import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import type { UsageRecordPayload } from '../rpcs'
import { Usage } from '../usage'

export const get = Effect.fn(function* get() {
  const { user } = yield* CurrentSession
  const usage = yield* Usage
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

export const record = Effect.fn(function* record(
  input: typeof UsageRecordPayload.Type
) {
  const { user } = yield* CurrentSession
  return yield* Effect.andThen(Usage, (usage) =>
    usage.record(user.id, input.feature)
  )
})
