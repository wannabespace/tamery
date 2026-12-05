import { CurrentSession } from '@tamery/api-contract/context'
import { QueriesRpcs } from '@tamery/api-contract/queries'
import { Effect } from 'effect'

import { Queries } from '../queries'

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
