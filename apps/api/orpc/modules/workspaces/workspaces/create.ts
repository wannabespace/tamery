import { WorkspacesRpcs } from '~/modules/workspaces/rpcs'
import { CreateWorkspace } from '~/modules/workspaces/rpcs/create-workspace'
import { legacyCall, orpc, permissionsMiddleware } from '~/orpc'

export const create = orpc
  .use(permissionsMiddleware)
  .input(CreateWorkspace.payloadSchema)
  .effect(function* createHandler({ input }) {
    const handler = yield* WorkspacesRpcs.accessHandler('CreateWorkspace')
    return yield* handler(input, legacyCall)
  })
