import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Queries } from '../queries'
import { QueriesRpcs } from '../rpcs'

export const removeSavedQueryHandler = QueriesRpcs.toLayerHandler(
  'RemoveSavedQuery',
  Effect.gen(function* makeRemoveSavedQuery() {
    const queries = yield* Queries
    return ({ id }) =>
      Effect.andThen(CurrentSession, ({ user }) => queries.remove(user.id, id))
  })
)
