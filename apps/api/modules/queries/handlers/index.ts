import { Layer } from 'effect'

import { createSavedQueryHandler } from './create-saved-query'
import { removeSavedQueryHandler } from './remove-saved-query'
import { savedQueryEventsHandler } from './saved-query-events'
import { syncSavedQueriesHandler } from './sync-saved-queries'
import { updateSavedQueryHandler } from './update-saved-query'

export const queriesHandlers = Layer.mergeAll(
  createSavedQueryHandler,
  removeSavedQueryHandler,
  savedQueryEventsHandler,
  syncSavedQueriesHandler,
  updateSavedQueryHandler
)
