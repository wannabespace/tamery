import {
  InvitationPayload,
  WorkspacePayload,
  WorkspacesInvitePayload,
  WorkspacesRemoveMemberPayload,
  WorkspacesRpcs,
  WorkspacesUpdateMemberRolePayload,
} from '~/modules/workspaces/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const members = orpc
  .use(authMiddleware)
  .input(WorkspacePayload)
  .effect(function* membersHandler({ input }) {
    const handler = yield* WorkspacesRpcs.accessHandler('ListWorkspaceMembers')
    return yield* handler(input, legacyCall)
  })

export const invite = orpc
  .use(authMiddleware)
  .input(WorkspacesInvitePayload)
  .effect(function* inviteHandler({ input }) {
    const handler = yield* WorkspacesRpcs.accessHandler('InviteWorkspaceMember')
    return yield* handler(input, legacyCall)
  })

export const cancelInvitation = orpc
  .use(authMiddleware)
  .input(InvitationPayload)
  .effect(function* cancelInvitationHandler({ input }) {
    const handler = yield* WorkspacesRpcs.accessHandler(
      'CancelWorkspaceInvitation'
    )
    return yield* handler(input, legacyCall)
  })

export const removeMember = orpc
  .use(authMiddleware)
  .input(WorkspacesRemoveMemberPayload)
  .effect(function* removeMemberHandler({ input }) {
    const handler = yield* WorkspacesRpcs.accessHandler('RemoveWorkspaceMember')
    return yield* handler(input, legacyCall)
  })

export const updateMemberRole = orpc
  .use(authMiddleware)
  .input(WorkspacesUpdateMemberRolePayload)
  .effect(function* updateMemberRoleHandler({ input }) {
    const handler = yield* WorkspacesRpcs.accessHandler(
      'UpdateWorkspaceMemberRole'
    )
    return yield* handler(input, legacyCall)
  })

export const leave = orpc
  .use(authMiddleware)
  .input(WorkspacePayload)
  .effect(function* leaveHandler({ input }) {
    const handler = yield* WorkspacesRpcs.accessHandler('LeaveWorkspace')
    return yield* handler(input, legacyCall)
  })
