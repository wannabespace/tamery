import { CurrentSession } from '@tamery/api-contract/context'
import { QueriesRpcs } from '@tamery/api-contract/queries'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { Queries } from '../queries'

export const removeSavedQueryHandler = QueriesRpcs.toLayerHandler(
  'RemoveSavedQuery',
  Effect.gen(function* makeRemoveSavedQuery() {
    const queries = yield* Queries
    return ({ id }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        queries.remove(user.id, id)
      ).pipe(Db.orDie)
  })
)
