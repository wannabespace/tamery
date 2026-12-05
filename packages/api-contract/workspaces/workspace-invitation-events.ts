import { Schema } from 'effect'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'

export const WorkspaceInvitationEvents = makeRpc('WorkspaceInvitationEvents', {
  stream: true,
  success: Schema.String,
}).middleware(Auth)
