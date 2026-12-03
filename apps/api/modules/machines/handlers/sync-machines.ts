import { machines as machinesTable } from '@tamery/db/schema'

import { createUserScopedSync } from '~/rpc/sync'

import { MachinesRpcs } from '../rpcs'
import { Machine } from '../rpcs/machine-events'

export const syncMachinesHandler = MachinesRpcs.toLayerHandler(
  'SyncMachines',
  createUserScopedSync(machinesTable, Machine)
)
