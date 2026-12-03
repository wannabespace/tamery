import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'
import { z } from 'zod'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { AuthApiError } from './accept-workspace-invitation'
import { InvitableRole } from './list-workspace-invitations'

export const WorkspaceId = Schema.String.check(Schema.isUUID(7))

export const InviteWorkspaceMember = Rpc.make('InviteWorkspaceMember', {
  error: AuthApiError,
  payload: {
    email: Schema.String.check(
      Schema.isPattern(z.regexes.email),
      Schema.isMaxLength(254)
    ),
    role: InvitableRole,
    workspaceId: WorkspaceId,
  },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
