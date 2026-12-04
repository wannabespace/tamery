import { MachinesRpcs } from '~/modules/machines/rpcs'
import { createSync } from '~/orpc/lib/sync'

export const sync = createSync(
  MachinesRpcs.accessHandler('SyncConnectionMachines')
)
