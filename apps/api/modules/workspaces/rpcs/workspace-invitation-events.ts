import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const WorkspaceInvitationEvents = Rpc.make('WorkspaceInvitationEvents', {
  defect: RpcDefect,
  stream: true,
  success: Schema.String,
}).middleware(Auth)
