import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Queries } from '../../queries'
import type { QueriesCreatePayload } from '../../rpcs'

export const create = Effect.fn('queries.create')(function* create(
  input: typeof QueriesCreatePayload.Type
) {
  const { user } = yield* CurrentSession
  const queries = yield* Queries
  return yield* queries.create(user.id, input)
})
