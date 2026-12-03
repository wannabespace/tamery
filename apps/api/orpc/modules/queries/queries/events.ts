import { QueriesRpcs } from '~/modules/queries/rpcs'
import { createEventsEndpoint } from '~/orpc/lib/sync'

export const events = createEventsEndpoint(
  QueriesRpcs.accessHandler('SavedQueryEvents')
)
