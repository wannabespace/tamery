import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'
import { AuthApiError, WorkspaceRole } from './schemas'

export const UpdateWorkspaceMemberRole = Rpc.make('UpdateWorkspaceMemberRole', {
  error: AuthApiError,
  payload: {
    memberId: Schema.String,
    role: WorkspaceRole,
    workspaceId: Uuid7,
  },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
