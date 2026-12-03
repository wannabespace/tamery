import {
  BadRequest,
  Conflict,
  Forbidden,
  InternalError,
  NotFound,
  Unauthorized,
} from '@tamery/shared/errors/http'
import { MissingPermission } from '@tamery/shared/errors/permissions'
import { KeepAlive } from '@tamery/shared/rpc'
import { INVITABLE_ROLES, WORKSPACE_ROLES } from '@tamery/shared/workspace'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'
import { z } from 'zod'

import { Auth, LogPayload, Permissions, RequestLog } from '../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../rpc/schemas'

const AuthApiError = Schema.Union([
  BadRequest,
  Conflict,
  Forbidden,
  InternalError,
  NotFound,
  Unauthorized,
])

const WorkspaceId = Schema.String.check(Schema.isUUID(7))

const InvitableRole = Schema.Literals(INVITABLE_ROLES)

const WorkspaceRole = Schema.Literals(WORKSPACE_ROLES)

const Invitation = { invitationId: Schema.String }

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

export const AcceptWorkspaceInvitation = Rpc.make('AcceptWorkspaceInvitation', {
  error: AuthApiError,
  payload: Invitation,
  success: Schema.Struct({ workspaceId: Schema.String }),
})
  .middleware(Auth)
  .annotate(LogPayload, true)

export const CancelWorkspaceInvitation = Rpc.make('CancelWorkspaceInvitation', {
  error: AuthApiError,
  payload: Invitation,
})
  .middleware(Auth)
  .annotate(LogPayload, true)

export const CreateWorkspace = Rpc.make('CreateWorkspace', {
  error: MissingPermission,
  payload: { name: Schema.NonEmptyString },
  success: Workspace,
})
  .middleware(Permissions)
  .annotate(LogPayload, true)

export const WorkspaceEvents = Rpc.make('WorkspaceEvents', {
  stream: true,
  success: Schema.Union([SyncChange(Workspace), KeepAlive]),
})
  .middleware(Auth)
  .annotate(LogPayload, true)

export const ListWorkspaceInvitations = Rpc.make('ListWorkspaceInvitations', {
  error: AuthApiError,
  success: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      inviterName: Schema.NullOr(Schema.String),
      role: InvitableRole,
      workspaceName: Schema.String,
    })
  ),
})
  .middleware(Auth)
  .annotate(LogPayload, true)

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

export const LeaveWorkspace = Rpc.make('LeaveWorkspace', {
  error: AuthApiError,
  payload: { workspaceId: WorkspaceId },
})
  .middleware(Auth)
  .annotate(LogPayload, true)

export const ListWorkspaceMembers = Rpc.make('ListWorkspaceMembers', {
  error: AuthApiError,
  payload: { workspaceId: WorkspaceId },
  success: Schema.Struct({
    invitations: Schema.Array(
      Schema.Struct({
        email: Schema.String,
        id: Schema.String,
        role: InvitableRole,
      })
    ),
    members: Schema.Array(
      Schema.Struct({
        email: Schema.String,
        id: Schema.String,
        isYou: Schema.Boolean,
        name: Schema.String,
        role: WorkspaceRole,
      })
    ),
  }),
})
  .middleware(Auth)
  .annotate(LogPayload, true)

export const RejectWorkspaceInvitation = Rpc.make('RejectWorkspaceInvitation', {
  error: AuthApiError,
  payload: Invitation,
})
  .middleware(Auth)
  .annotate(LogPayload, true)

export const RemoveWorkspaceMember = Rpc.make('RemoveWorkspaceMember', {
  error: AuthApiError,
  payload: { memberId: Schema.String, workspaceId: WorkspaceId },
})
  .middleware(Auth)
  .annotate(LogPayload, true)

export const RenameWorkspace = Rpc.make('RenameWorkspace', {
  error: Forbidden,
  payload: { name: Schema.NonEmptyString, workspaceId: WorkspaceId },
})
  .middleware(Auth)
  .annotate(LogPayload, true)

export const SyncWorkspaces = Rpc.make('SyncWorkspaces', {
  payload: SyncPayload,
  success: Schema.mutable(Schema.Array(SyncChange(Workspace))),
})
  .middleware(Auth)
  .annotate(LogPayload, true)

export const UpdateWorkspaceMemberRole = Rpc.make('UpdateWorkspaceMemberRole', {
  error: AuthApiError,
  payload: {
    memberId: Schema.String,
    role: WorkspaceRole,
    workspaceId: WorkspaceId,
  },
})
  .middleware(Auth)
  .annotate(LogPayload, true)

export const WorkspacesRpcs = RpcGroup.make(
  AcceptWorkspaceInvitation,
  CancelWorkspaceInvitation,
  CreateWorkspace,
  WorkspaceEvents,
  ListWorkspaceInvitations,
  InviteWorkspaceMember,
  LeaveWorkspace,
  ListWorkspaceMembers,
  RejectWorkspaceInvitation,
  RemoveWorkspaceMember,
  RenameWorkspace,
  SyncWorkspaces,
  UpdateWorkspaceMemberRole
).middleware(RequestLog)
