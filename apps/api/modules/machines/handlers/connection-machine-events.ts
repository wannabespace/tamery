import { createEvents } from '~/rpc/sync'

import { connectionMachineEvents } from '../publishers'
import { MachinesRpcs } from '../rpcs'

export const connectionMachineEventsHandler = MachinesRpcs.toLayerHandler(
  'ConnectionMachineEvents',
  createEvents(connectionMachineEvents)
)
