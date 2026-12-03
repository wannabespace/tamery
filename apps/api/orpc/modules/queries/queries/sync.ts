import { QueriesRpcs } from '~/modules/queries/rpcs'
import { createSync } from '~/orpc/lib/sync'

export const sync = createSync(QueriesRpcs.accessHandler('SyncSavedQueries'))
