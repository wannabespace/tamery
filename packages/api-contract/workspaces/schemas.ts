import {
  BadRequest,
  Conflict,
  Forbidden,
  InternalError,
  NotFound,
  Unauthorized,
} from '@tamery/shared/errors/http'
import { INVITABLE_ROLES, WORKSPACE_ROLES } from '@tamery/shared/workspace'
import { Schema } from 'effect'

export const AuthApiError = Schema.Union([
  BadRequest,
  Conflict,
  Forbidden,
  InternalError,
  NotFound,
  Unauthorized,
])

export const Invitation = { invitationId: Schema.String }

export const WorkspaceRole = Schema.Literals(WORKSPACE_ROLES)

export const InvitableRole = Schema.Literals(INVITABLE_ROLES)

export const Workspace = Schema.Struct({
  createdAt: Schema.Date,
  id: Schema.String,
  logo: Schema.NullOr(Schema.String),
  metadata: Schema.NullOr(Schema.String),
  name: Schema.String,
  role: WorkspaceRole,
  slug: Schema.String,
  updatedAt: Schema.Date,
})
