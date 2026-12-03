import { ConnectionsRpcs } from '~/modules/connections/rpcs'
import { createSync } from '~/orpc/lib/sync'

export const sync = createSync(
  ConnectionsRpcs.accessHandler('SyncConnectionResources')
)
