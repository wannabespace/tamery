import { createEvents } from '~/rpc/sync'

import { machineEvents } from '../publishers'
import { MachinesRpcs } from '../rpcs'

export const machineEventsHandler = MachinesRpcs.toLayerHandler(
  'MachineEvents',
  createEvents(machineEvents)
)
