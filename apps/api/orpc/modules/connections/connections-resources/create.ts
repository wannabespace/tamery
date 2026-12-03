import {
  ConnectionsRpcs,
  CreateConnectionResource,
} from '~/modules/connections/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const create = orpc
  .use(authMiddleware)
  .input(CreateConnectionResource.payloadSchema)
  .effect(function* createHandler({ input }) {
    const handler = yield* ConnectionsRpcs.accessHandler(
      'CreateConnectionResource'
    )
    return yield* handler(input, legacyCall)
  })
