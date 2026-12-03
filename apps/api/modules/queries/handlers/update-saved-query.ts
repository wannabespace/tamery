import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Queries } from '../queries'
import { QueriesRpcs } from '../rpcs'

export const updateSavedQueryHandler = QueriesRpcs.toLayerHandler(
  'UpdateSavedQuery',
  Effect.gen(function* makeUpdateSavedQuery() {
    const queries = yield* Queries
    return (input) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        queries.update(user.id, input)
      )
  })
)
