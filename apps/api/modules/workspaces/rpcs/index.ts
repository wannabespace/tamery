import { RpcGroup } from 'effect/rpc'

import { RequestLog } from '../../../rpc/middleware'
import { AcceptWorkspaceInvitation } from './accept-workspace-invitation'
import { CancelWorkspaceInvitation } from './cancel-workspace-invitation'
import { CreateWorkspace } from './create-workspace'
import { InviteWorkspaceMember } from './invite-workspace-member'
import { LeaveWorkspace } from './leave-workspace'
import { ListWorkspaceInvitations } from './list-workspace-invitations'
import { ListWorkspaceMembers } from './list-workspace-members'
import { RejectWorkspaceInvitation } from './reject-workspace-invitation'
import { RemoveWorkspaceMember } from './remove-workspace-member'
import { RenameWorkspace } from './rename-workspace'
import { SyncWorkspaces } from './sync-workspaces'
import { UpdateWorkspaceMemberRole } from './update-workspace-member-role'
import { WorkspaceEvents } from './workspace-events'
import { WorkspaceInvitationEvents } from './workspace-invitation-events'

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
  UpdateWorkspaceMemberRole,
  WorkspaceInvitationEvents
).middleware(RequestLog)
