import { ConnectionsRpcs } from '~/modules/connections/rpcs'
import { createEventsEndpoint } from '~/orpc/lib/sync'

export const events = createEventsEndpoint(
  ConnectionsRpcs.accessHandler('ConnectionResourceEvents')
)
