import { connectionMachines as connectionMachinesTable } from '@tamery/db/schema'

import { createUserScopedSync } from '~/rpc/sync'

import { MachinesRpcs } from '../rpcs'
import { ConnectionMachine } from '../rpcs/schemas'

export const syncConnectionMachinesHandler = MachinesRpcs.toLayerHandler(
  'SyncConnectionMachines',
  createUserScopedSync(connectionMachinesTable, ConnectionMachine)
)
