import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Queries } from '../../queries'
import type { QueriesUpdatePayload } from '../../rpcs'

export const update = Effect.fn('queries.update')(function* update(
  input: typeof QueriesUpdatePayload.Type
) {
  const { user } = yield* CurrentSession
  const queries = yield* Queries
  return yield* queries.update(user.id, input)
})
