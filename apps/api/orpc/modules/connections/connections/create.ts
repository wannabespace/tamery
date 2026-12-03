import { ConnectionsRpcs } from '~/modules/connections/rpcs'
import { CreateConnection } from '~/modules/connections/rpcs/create-connection'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const create = orpc
  .use(authMiddleware)
  .input(CreateConnection.payloadSchema)
  .effect(function* createHandler({ input }) {
    const handler = yield* ConnectionsRpcs.accessHandler('CreateConnection')
    return yield* handler(input, legacyCall)
  })
