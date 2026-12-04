import { Publisher } from '~/platform/publisher'
import { SyncChange } from '~/rpc/schemas'

import { Workspace } from './rpcs/schemas'

export const workspaceEvents = Publisher.channel(
  'publisher:workspaces',
  SyncChange(Workspace)
)
