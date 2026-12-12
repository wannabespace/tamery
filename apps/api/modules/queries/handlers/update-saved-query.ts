import { CurrentSession } from '@tamery/api-contract/context'
import { QueriesRpcs } from '@tamery/api-contract/queries'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { Queries } from '../queries'

export const updateSavedQueryHandler = QueriesRpcs.toLayerHandler(
  'UpdateSavedQuery',
  Effect.gen(function* makeUpdateSavedQuery() {
    const queries = yield* Queries
    return (input) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        queries.update(user.id, input)
      ).pipe(Db.orDie)
  })
)
