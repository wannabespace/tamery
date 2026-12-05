import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth } from '../middleware'

export const WorkspaceInvitationEvents = makeRpc('WorkspaceInvitationEvents', {
  stream: true,
  success: Schema.String,
}).middleware(Auth)
