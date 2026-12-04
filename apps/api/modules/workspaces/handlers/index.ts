import { Layer } from 'effect'

import { acceptWorkspaceInvitationHandler } from './accept-workspace-invitation'
import { cancelWorkspaceInvitationHandler } from './cancel-workspace-invitation'
import { createWorkspaceHandler } from './create-workspace'
import { inviteWorkspaceMemberHandler } from './invite-workspace-member'
import { leaveWorkspaceHandler } from './leave-workspace'
import { listWorkspaceInvitationsHandler } from './list-workspace-invitations'
import { listWorkspaceMembersHandler } from './list-workspace-members'
import { rejectWorkspaceInvitationHandler } from './reject-workspace-invitation'
import { removeWorkspaceMemberHandler } from './remove-workspace-member'
import { renameWorkspaceHandler } from './rename-workspace'
import { syncWorkspacesHandler } from './sync-workspaces'
import { updateWorkspaceMemberRoleHandler } from './update-workspace-member-role'
import { workspaceEventsHandler } from './workspace-events'
import { workspaceInvitationEventsHandler } from './workspace-invitation-events'

export const workspacesHandlers = Layer.mergeAll(
  acceptWorkspaceInvitationHandler,
  cancelWorkspaceInvitationHandler,
  createWorkspaceHandler,
  inviteWorkspaceMemberHandler,
  leaveWorkspaceHandler,
  listWorkspaceInvitationsHandler,
  listWorkspaceMembersHandler,
  rejectWorkspaceInvitationHandler,
  removeWorkspaceMemberHandler,
  renameWorkspaceHandler,
  syncWorkspacesHandler,
  updateWorkspaceMemberRoleHandler,
  workspaceEventsHandler,
  workspaceInvitationEventsHandler
)
