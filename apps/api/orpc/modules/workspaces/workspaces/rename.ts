import { WorkspacesRpcs } from '~/modules/workspaces/rpcs'
import { RenameWorkspace } from '~/modules/workspaces/rpcs/rename-workspace'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const rename = orpc
  .use(authMiddleware)
  .input(RenameWorkspace.payloadSchema)
  .effect(function* renameHandler({ input }) {
    const handler = yield* WorkspacesRpcs.accessHandler('RenameWorkspace')
    return yield* handler(input, legacyCall)
  })
