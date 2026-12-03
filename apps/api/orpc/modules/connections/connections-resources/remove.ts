import { ConnectionsRpcs } from '~/modules/connections/rpcs'
import { RemoveConnectionResource } from '~/modules/connections/rpcs/remove-connection-resource'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(RemoveConnectionResource.payloadSchema)
  .effect(function* removeHandler({ input }) {
    const handler = yield* ConnectionsRpcs.accessHandler(
      'RemoveConnectionResource'
    )
    return yield* handler(input, legacyCall)
  })
