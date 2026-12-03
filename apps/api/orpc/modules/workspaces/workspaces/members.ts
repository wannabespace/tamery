import { WorkspacesRpcs } from '~/modules/workspaces/rpcs'
import { CancelWorkspaceInvitation } from '~/modules/workspaces/rpcs/cancel-workspace-invitation'
import { InviteWorkspaceMember } from '~/modules/workspaces/rpcs/invite-workspace-member'
import { LeaveWorkspace } from '~/modules/workspaces/rpcs/leave-workspace'
import { ListWorkspaceMembers } from '~/modules/workspaces/rpcs/list-workspace-members'
import { RemoveWorkspaceMember } from '~/modules/workspaces/rpcs/remove-workspace-member'
import { UpdateWorkspaceMemberRole } from '~/modules/workspaces/rpcs/update-workspace-member-role'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const members = orpc
  .use(authMiddleware)
  .input(ListWorkspaceMembers.payloadSchema)
  .effect(function* membersHandler({ input }) {
    const handler = yield* WorkspacesRpcs.accessHandler('ListWorkspaceMembers')
    return yield* handler(input, legacyCall)
  })

export const invite = orpc
  .use(authMiddleware)
  .input(InviteWorkspaceMember.payloadSchema)
  .effect(function* inviteHandler({ input }) {
    const handler = yield* WorkspacesRpcs.accessHandler('InviteWorkspaceMember')
    return yield* handler(input, legacyCall)
  })

export const cancelInvitation = orpc
  .use(authMiddleware)
  .input(CancelWorkspaceInvitation.payloadSchema)
  .effect(function* cancelInvitationHandler({ input }) {
    const handler = yield* WorkspacesRpcs.accessHandler(
      'CancelWorkspaceInvitation'
    )
    return yield* handler(input, legacyCall)
  })

export const removeMember = orpc
  .use(authMiddleware)
  .input(RemoveWorkspaceMember.payloadSchema)
  .effect(function* removeMemberHandler({ input }) {
    const handler = yield* WorkspacesRpcs.accessHandler('RemoveWorkspaceMember')
    return yield* handler(input, legacyCall)
  })

export const updateMemberRole = orpc
  .use(authMiddleware)
  .input(UpdateWorkspaceMemberRole.payloadSchema)
  .effect(function* updateMemberRoleHandler({ input }) {
    const handler = yield* WorkspacesRpcs.accessHandler(
      'UpdateWorkspaceMemberRole'
    )
    return yield* handler(input, legacyCall)
  })

export const leave = orpc
  .use(authMiddleware)
  .input(LeaveWorkspace.payloadSchema)
  .effect(function* leaveHandler({ input }) {
    const handler = yield* WorkspacesRpcs.accessHandler('LeaveWorkspace')
    return yield* handler(input, legacyCall)
  })
