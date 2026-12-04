import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const WorkspaceInvitationEvents = Rpc.make('WorkspaceInvitationEvents', {
  stream: true,
  success: Schema.String,
}).middleware(Auth)
