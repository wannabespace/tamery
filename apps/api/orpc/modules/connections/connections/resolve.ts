import { ConnectionsRpcs, ResolveConnection } from '~/modules/connections/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const resolve = orpc
  .use(authMiddleware)
  .input(ResolveConnection.payloadSchema)
  .effect(function* resolveHandler({ input }) {
    const handler = yield* ConnectionsRpcs.accessHandler('ResolveConnection')
    return yield* handler(input, legacyCall)
  })
