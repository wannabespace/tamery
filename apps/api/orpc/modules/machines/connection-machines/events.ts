import { MachinesRpcs } from '~/modules/machines/rpcs'
import { createEventsEndpoint } from '~/orpc/lib/sync'

export const events = createEventsEndpoint(
  MachinesRpcs.accessHandler('ConnectionMachineEvents')
)
