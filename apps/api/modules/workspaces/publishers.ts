import { Publisher } from '~/platform/publisher'
import { SyncChange } from '~/rpc/schemas'

import { Workspace } from './rpcs/create-workspace'

export const workspaceEvents = Publisher.channel(
  'publisher:workspaces',
  SyncChange(Workspace)
)
