import { Layer } from 'effect'

import { getSafeEntryValuesHandler } from './get-safe-entry-values'
import { listSafeEntriesHandler } from './list-safe-entries'
import { removeSafeEntryHandler } from './remove-safe-entry'
import { setSafeEntryHandler } from './set-safe-entry'

export const safeStorageHandlers = Layer.mergeAll(
  getSafeEntryValuesHandler,
  listSafeEntriesHandler,
  removeSafeEntryHandler,
  setSafeEntryHandler
)
