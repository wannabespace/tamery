import { ConnectionsRpcs } from '~/modules/connections/rpcs'
import { MoveConnection } from '~/modules/connections/rpcs/move-connection'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const move = orpc
  .use(authMiddleware)
  .input(MoveConnection.payloadSchema)
  .effect(function* moveHandler({ input }) {
    const handler = yield* ConnectionsRpcs.accessHandler('MoveConnection')
    return yield* handler(input, legacyCall)
  })
