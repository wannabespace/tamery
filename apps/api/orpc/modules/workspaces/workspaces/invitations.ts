import {
  AcceptWorkspaceInvitation,
  RejectWorkspaceInvitation,
  WorkspacesRpcs,
} from '~/modules/workspaces/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const invitations = orpc
  .use(authMiddleware)
  .effect(function* invitationsHandler() {
    const handler = yield* WorkspacesRpcs.accessHandler(
      'ListWorkspaceInvitations'
    )
    return yield* handler(undefined, legacyCall)
  })

export const acceptInvitation = orpc
  .use(authMiddleware)
  .input(AcceptWorkspaceInvitation.payloadSchema)
  .effect(function* acceptInvitationHandler({ input }) {
    const handler = yield* WorkspacesRpcs.accessHandler(
      'AcceptWorkspaceInvitation'
    )
    return yield* handler(input, legacyCall)
  })

export const rejectInvitation = orpc
  .use(authMiddleware)
  .input(RejectWorkspaceInvitation.payloadSchema)
  .effect(function* rejectInvitationHandler({ input }) {
    const handler = yield* WorkspacesRpcs.accessHandler(
      'RejectWorkspaceInvitation'
    )
    return yield* handler(input, legacyCall)
  })
