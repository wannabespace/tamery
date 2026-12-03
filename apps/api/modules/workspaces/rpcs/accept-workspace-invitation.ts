import {
  BadRequest,
  Conflict,
  Forbidden,
  InternalError,
  NotFound,
  Unauthorized,
} from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'

export const AuthApiError = Schema.Union([
  BadRequest,
  Conflict,
  Forbidden,
  InternalError,
  NotFound,
  Unauthorized,
])

export const Invitation = { invitationId: Schema.String }

export const AcceptWorkspaceInvitation = Rpc.make('AcceptWorkspaceInvitation', {
  error: AuthApiError,
  payload: Invitation,
  success: Schema.Struct({ workspaceId: Schema.String }),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
