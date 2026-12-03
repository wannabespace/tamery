import {
  ConnectionsRpcs,
  ConnectionsResourcesCreatePayload,
} from '~/modules/connections/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const create = orpc
  .use(authMiddleware)
  .input(ConnectionsResourcesCreatePayload)
  .effect(function* createHandler({ input }) {
    const handler = yield* ConnectionsRpcs.accessHandler(
      'CreateConnectionResource'
    )
    return yield* handler(input, legacyCall)
  })
