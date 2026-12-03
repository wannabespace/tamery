import { queries as queriesTable } from '@tamery/db/schema'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'
import { createEvents, createUserScopedSync } from '~/rpc/sync'

import { publisher } from './publisher'
import { Queries } from './queries'
import { QueriesRpcs } from './rpcs'
import { SavedQuery } from './rpcs/create-saved-query'

export const queriesHandlers = QueriesRpcs.toLayer(
  Effect.gen(function* makeQueriesHandlers() {
    const queries = yield* Queries

    return QueriesRpcs.of({
      CreateSavedQuery: (input) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          queries.create(user.id, input)
        ),
      SavedQueryEvents: createEvents(publisher),
      RemoveSavedQuery: ({ id }) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          queries.remove(user.id, id)
        ),
      SyncSavedQueries: createUserScopedSync(queriesTable, SavedQuery),
      UpdateSavedQuery: (input) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          queries.update(user.id, input)
        ),
    })
  })
)
