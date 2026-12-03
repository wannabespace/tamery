import { RenameWorkspace, WorkspacesRpcs } from '~/modules/workspaces/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const rename = orpc
  .use(authMiddleware)
  .input(RenameWorkspace.payloadSchema)
  .effect(function* renameHandler({ input }) {
    const handler = yield* WorkspacesRpcs.accessHandler('RenameWorkspace')
    return yield* handler(input, legacyCall)
  })
