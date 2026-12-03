import { Publisher } from '~/platform/publisher'
import { SyncChange } from '~/rpc/schemas'

import { SavedQuery } from './rpcs/schemas'

export const publisher = Publisher.channel(
  'publisher:queries',
  SyncChange(SavedQuery)
)
