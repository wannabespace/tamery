import { QueriesRpcs } from '@tamery/api-contract/queries'

import { createEvents } from '~/rpc/sync'

import { publisher } from '../publisher'

export const savedQueryEventsHandler = QueriesRpcs.toLayerHandler(
  'SavedQueryEvents',
  createEvents(publisher)
)
