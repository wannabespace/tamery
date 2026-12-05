import { MachinesRpcs } from '@tamery/api-contract/machines'
import { ConnectionMachine } from '@tamery/api-contract/machines/schemas'
import { connectionMachines as connectionMachinesTable } from '@tamery/db/schema'

import { createUserScopedSync } from '~/rpc/sync'

export const syncConnectionMachinesHandler = MachinesRpcs.toLayerHandler(
  'SyncConnectionMachines',
  createUserScopedSync(connectionMachinesTable, ConnectionMachine)
)
