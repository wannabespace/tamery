import { MachinesRpcs } from '@tamery/api-contract/machines'

import { createEvents } from '~/rpc/sync'

import { machineEvents } from '../publishers'

export const machineEventsHandler = MachinesRpcs.toLayerHandler(
  'MachineEvents',
  createEvents(machineEvents)
)
