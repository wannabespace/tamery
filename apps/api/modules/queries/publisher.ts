import { SavedQuery } from '@tamery/api-contract/queries/schemas'
import { SyncChange } from '@tamery/api-contract/schemas'

import { Publisher } from '~/platform/publisher'

export const publisher = Publisher.channel(
  'publisher:queries',
  SyncChange(SavedQuery)
)
