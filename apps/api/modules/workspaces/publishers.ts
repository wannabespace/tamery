import { SyncChange } from '@tamery/api-contract/schemas'
import { Workspace } from '@tamery/api-contract/workspaces/schemas'
import { Schema } from 'effect'

import { Publisher } from '~/platform/publisher'

export const workspaceEvents = Publisher.channel(
  'publisher:workspaces',
  SyncChange(Workspace)
)

export const invitationEvents = Publisher.channel(
  'publisher:workspace-invitations',
  Schema.String
)
