import { createEvents } from '~/rpc/sync'

import { publisher } from '../publisher'
import { QueriesRpcs } from '../rpcs'

export const savedQueryEventsHandler = QueriesRpcs.toLayerHandler(
  'SavedQueryEvents',
  createEvents(publisher)
)
