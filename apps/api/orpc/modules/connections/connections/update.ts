import { ConnectionsRpcs } from '~/modules/connections/rpcs'
import { UpdateConnection } from '~/modules/connections/rpcs/update-connection'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const update = orpc
  .use(authMiddleware)
  .input(UpdateConnection.payloadSchema)
  .effect(function* updateHandler({ input }) {
    const handler = yield* ConnectionsRpcs.accessHandler('UpdateConnection')
    return yield* handler(input, legacyCall)
  })
