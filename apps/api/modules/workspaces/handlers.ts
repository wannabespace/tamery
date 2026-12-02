import * as handlers from './routers/workspaces'
import { WorkspacesRpcs } from './rpcs'

export const workspacesHandlers = WorkspacesRpcs.toLayer({
  'workspaces.acceptInvitation': handlers.acceptInvitation,
  'workspaces.cancelInvitation': handlers.cancelInvitation,
  'workspaces.create': handlers.create,
  'workspaces.events': handlers.events,
  'workspaces.invitations': handlers.invitations,
  'workspaces.invite': handlers.invite,
  'workspaces.leave': handlers.leave,
  'workspaces.members': handlers.members,
  'workspaces.rejectInvitation': handlers.rejectInvitation,
  'workspaces.removeMember': handlers.removeMember,
  'workspaces.rename': handlers.rename,
  'workspaces.sync': handlers.sync,
  'workspaces.updateMemberRole': handlers.updateMemberRole,
})
