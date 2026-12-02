import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Queries } from '../../queries'
import type { QueriesRemovePayload } from '../../rpcs'

export const remove = Effect.fn('queries.remove')(function* remove(
  input: typeof QueriesRemovePayload.Type
) {
  const { user } = yield* CurrentSession
  const queries = yield* Queries
  yield* queries.remove(user.id, input.id)
})
