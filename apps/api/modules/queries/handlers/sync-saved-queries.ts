import { QueriesRpcs } from '@tamery/api-contract/queries'
import { SavedQuery } from '@tamery/api-contract/queries/schemas'
import { queries as queriesTable } from '@tamery/db/schema'

import { createUserScopedSync } from '~/rpc/sync'

export const syncSavedQueriesHandler = QueriesRpcs.toLayerHandler(
  'SyncSavedQueries',
  createUserScopedSync(queriesTable, SavedQuery)
)
