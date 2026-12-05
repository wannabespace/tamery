import { MachinesRpcs } from '@tamery/api-contract/machines'
import { Machine } from '@tamery/api-contract/machines/schemas'
import { machines as machinesTable } from '@tamery/db/schema'

import { createUserScopedSync } from '~/rpc/sync'

export const syncMachinesHandler = MachinesRpcs.toLayerHandler(
  'SyncMachines',
  createUserScopedSync(machinesTable, Machine)
)
