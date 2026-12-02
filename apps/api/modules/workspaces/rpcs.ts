import {
  BadRequest,
  Conflict,
  Forbidden,
  InternalError,
  NotFound,
  Unauthorized,
} from '@tamery/shared/errors/http'
import { MissingPermission } from '@tamery/shared/errors/permissions'
import { Output } from '@tamery/shared/rpc'
import type { Handled } from '@tamery/shared/rpc'
import { INVITABLE_ROLES, WORKSPACE_ROLES } from '@tamery/shared/workspace'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'
import { z } from 'zod'

import { Auth, Permissions, RequestLog } from '../../rpc/middleware'
import { SyncPayload } from '../../rpc/schemas'
import type * as handlers from './routers/workspaces'

const AuthApiError = Schema.Union([
  BadRequest,
  Conflict,
  Forbidden,
  InternalError,
  NotFound,
  Unauthorized,
])

const WorkspaceId = Schema.String.check(Schema.isUUID(7))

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
  role: Schema.Literals(INVITABLE_ROLES),
  workspaceId: WorkspaceId,
})

export const WorkspacesRemoveMemberPayload = Schema.Struct({
  memberId: Schema.String,
  workspaceId: WorkspaceId,
})

export const WorkspacesUpdateMemberRolePayload = Schema.Struct({
  memberId: Schema.String,
  role: Schema.Literals(WORKSPACE_ROLES),
  workspaceId: WorkspaceId,
})

export const WorkspacesRenamePayload = Schema.Struct({
  name: Schema.NonEmptyString,
  workspaceId: WorkspaceId,
})

export const WorkspacesRpcs = RpcGroup.make(
  Rpc.make('workspaces.acceptInvitation', {
    error: AuthApiError,
    payload: InvitationPayload,
    success: Output<Handled<typeof handlers.acceptInvitation>>(),
  }).middleware(Auth),
  Rpc.make('workspaces.cancelInvitation', {
    error: AuthApiError,
    payload: InvitationPayload,
    success: Output<Handled<typeof handlers.cancelInvitation>>(),
  }).middleware(Auth),
  Rpc.make('workspaces.create', {
    error: MissingPermission,
    payload: WorkspacesCreatePayload,
    success: Output<Handled<typeof handlers.create>>(),
  }).middleware(Permissions),
  Rpc.make('workspaces.events', {
    stream: true,
    success: Output<Handled<typeof handlers.events>>(),
  }).middleware(Auth),
  Rpc.make('workspaces.invitations', {
    error: AuthApiError,
    success: Output<Handled<typeof handlers.invitations>>(),
  }).middleware(Auth),
  Rpc.make('workspaces.invite', {
    error: AuthApiError,
    payload: WorkspacesInvitePayload,
    success: Output<Handled<typeof handlers.invite>>(),
  }).middleware(Auth),
  Rpc.make('workspaces.leave', {
    error: AuthApiError,
    payload: WorkspacePayload,
    success: Output<Handled<typeof handlers.leave>>(),
  }).middleware(Auth),
  Rpc.make('workspaces.members', {
    error: AuthApiError,
    payload: WorkspacePayload,
    success: Output<Handled<typeof handlers.members>>(),
  }).middleware(Auth),
  Rpc.make('workspaces.rejectInvitation', {
    error: AuthApiError,
    payload: InvitationPayload,
    success: Output<Handled<typeof handlers.rejectInvitation>>(),
  }).middleware(Auth),
  Rpc.make('workspaces.removeMember', {
    error: AuthApiError,
    payload: WorkspacesRemoveMemberPayload,
    success: Output<Handled<typeof handlers.removeMember>>(),
  }).middleware(Auth),
  Rpc.make('workspaces.rename', {
    error: Forbidden,
    payload: WorkspacesRenamePayload,
    success: Output<Handled<typeof handlers.rename>>(),
  }).middleware(Auth),
  Rpc.make('workspaces.sync', {
    payload: SyncPayload,
    success: Output<Handled<typeof handlers.sync>>(),
  }).middleware(Auth),
  Rpc.make('workspaces.updateMemberRole', {
    error: AuthApiError,
    payload: WorkspacesUpdateMemberRolePayload,
    success: Output<Handled<typeof handlers.updateMemberRole>>(),
  }).middleware(Auth)
).middleware(RequestLog)
