import {
  WorkspacesCreatePayload,
  WorkspacesRpcs,
} from '~/modules/workspaces/rpcs'
import { legacyCall, orpc, permissionsMiddleware } from '~/orpc'

export const create = orpc
  .use(permissionsMiddleware)
  .input(WorkspacesCreatePayload)
  .effect(function* createHandler({ input }) {
    const handler = yield* WorkspacesRpcs.accessHandler('CreateWorkspace')
    return yield* handler(input, legacyCall)
  })
