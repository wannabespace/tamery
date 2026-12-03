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

export const WorkspacesCreatePayload = Schema.Struct({
  name: Schema.NonEmptyString,
})

export const InvitationPayload = Schema.Struct({ invitationId: Schema.String })

export const WorkspacePayload = Schema.Struct({ workspaceId: WorkspaceId })

export const WorkspacesInvitePayload = Schema.Struct({
  email: Schema.String.check(
    Schema.isPattern(z.regexes.email),
    Schema.isMaxLength(254)
  ),
  role: InvitableRole,
  workspaceId: WorkspaceId,
})

export const WorkspacesRemoveMemberPayload = Schema.Struct({
  memberId: Schema.String,
  workspaceId: WorkspaceId,
})

export const WorkspacesUpdateMemberRolePayload = Schema.Struct({
  memberId: Schema.String,
  role: WorkspaceRole,
  workspaceId: WorkspaceId,
})

export const WorkspacesRenamePayload = Schema.Struct({
  name: Schema.NonEmptyString,
  workspaceId: WorkspaceId,
})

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

export const WorkspacesRpcs = RpcGroup.make(
  Rpc.make('AcceptWorkspaceInvitation', {
    error: AuthApiError,
    payload: InvitationPayload,
    success: Schema.Struct({ workspaceId: Schema.String }),
  })
    .middleware(Auth)
    .annotate(LogPayload, true),
  Rpc.make('CancelWorkspaceInvitation', {
    error: AuthApiError,
    payload: InvitationPayload,
  })
    .middleware(Auth)
    .annotate(LogPayload, true),
  Rpc.make('CreateWorkspace', {
    error: MissingPermission,
    payload: WorkspacesCreatePayload,
    success: Workspace,
  })
    .middleware(Permissions)
    .annotate(LogPayload, true),
  Rpc.make('WorkspaceEvents', {
    stream: true,
    success: Schema.Union([SyncChange(Workspace), KeepAlive]),
  })
    .middleware(Auth)
    .annotate(LogPayload, true),
  Rpc.make('ListWorkspaceInvitations', {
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
    .annotate(LogPayload, true),
  Rpc.make('InviteWorkspaceMember', {
    error: AuthApiError,
    payload: WorkspacesInvitePayload,
  })
    .middleware(Auth)
    .annotate(LogPayload, true),
  Rpc.make('LeaveWorkspace', {
    error: AuthApiError,
    payload: WorkspacePayload,
  })
    .middleware(Auth)
    .annotate(LogPayload, true),
  Rpc.make('ListWorkspaceMembers', {
    error: AuthApiError,
    payload: WorkspacePayload,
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
    .annotate(LogPayload, true),
  Rpc.make('RejectWorkspaceInvitation', {
    error: AuthApiError,
    payload: InvitationPayload,
  })
    .middleware(Auth)
    .annotate(LogPayload, true),
  Rpc.make('RemoveWorkspaceMember', {
    error: AuthApiError,
    payload: WorkspacesRemoveMemberPayload,
  })
    .middleware(Auth)
    .annotate(LogPayload, true),
  Rpc.make('RenameWorkspace', {
    error: Forbidden,
    payload: WorkspacesRenamePayload,
  })
    .middleware(Auth)
    .annotate(LogPayload, true),
  Rpc.make('SyncWorkspaces', {
    payload: SyncPayload,
    success: Schema.mutable(Schema.Array(SyncChange(Workspace))),
  })
    .middleware(Auth)
    .annotate(LogPayload, true),
  Rpc.make('UpdateWorkspaceMemberRole', {
    error: AuthApiError,
    payload: WorkspacesUpdateMemberRolePayload,
  })
    .middleware(Auth)
    .annotate(LogPayload, true)
).middleware(RequestLog)
