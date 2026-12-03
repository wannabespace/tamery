import { queries as queriesTable } from '@tamery/db/schema'

import { createUserScopedSync } from '~/rpc/sync'

import { QueriesRpcs } from '../rpcs'
import { SavedQuery } from '../rpcs/schemas'

export const syncSavedQueriesHandler = QueriesRpcs.toLayerHandler(
  'SyncSavedQueries',
  createUserScopedSync(queriesTable, SavedQuery)
)
