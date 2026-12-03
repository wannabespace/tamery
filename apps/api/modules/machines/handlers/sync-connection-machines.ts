import { connectionMachines as connectionMachinesTable } from '@tamery/db/schema'

import { createUserScopedSync } from '~/rpc/sync'

import { MachinesRpcs } from '../rpcs'
import { ConnectionMachine } from '../rpcs/create-connection-machine'

export const syncConnectionMachinesHandler = MachinesRpcs.toLayerHandler(
  'SyncConnectionMachines',
  createUserScopedSync(connectionMachinesTable, ConnectionMachine)
)
