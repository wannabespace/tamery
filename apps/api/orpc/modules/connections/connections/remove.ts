import { ConnectionsRpcs } from '~/modules/connections/rpcs'
import { RemoveConnection } from '~/modules/connections/rpcs/remove-connection'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(RemoveConnection.payloadSchema)
  .effect(function* removeHandler({ input }) {
    const handler = yield* ConnectionsRpcs.accessHandler('RemoveConnection')
    return yield* handler(input, legacyCall)
  })
