import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Queries } from '../queries'
import { QueriesRpcs } from '../rpcs'

export const createSavedQueryHandler = QueriesRpcs.toLayerHandler(
  'CreateSavedQuery',
  Effect.gen(function* makeCreateSavedQuery() {
    const queries = yield* Queries
    return (input) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        queries.create(user.id, input)
      )
  })
)
