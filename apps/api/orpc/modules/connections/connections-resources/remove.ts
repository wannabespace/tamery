import {
  ConnectionsRpcs,
  RemoveConnectionResource,
} from '~/modules/connections/rpcs'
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
