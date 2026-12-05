import { MachinesRpcs } from '@tamery/api-contract/machines'

import { createEvents } from '~/rpc/sync'

import { connectionMachineEvents } from '../publishers'

export const connectionMachineEventsHandler = MachinesRpcs.toLayerHandler(
  'ConnectionMachineEvents',
  createEvents(connectionMachineEvents)
)
