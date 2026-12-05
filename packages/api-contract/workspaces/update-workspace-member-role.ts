import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth, LogPayload } from '../middleware'
import { AuthApiError, WorkspaceRole } from './schemas'

export const UpdateWorkspaceMemberRole = makeRpc('UpdateWorkspaceMemberRole', {
  error: AuthApiError,
  payload: {
    memberId: Schema.String,
    role: WorkspaceRole,
    workspaceId: Uuid7,
  },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
