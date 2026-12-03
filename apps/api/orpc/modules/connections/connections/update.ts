import { ConnectionsRpcs, UpdateConnection } from '~/modules/connections/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const update = orpc
  .use(authMiddleware)
  .input(UpdateConnection.payloadSchema)
  .effect(function* updateHandler({ input }) {
    const handler = yield* ConnectionsRpcs.accessHandler('UpdateConnection')
    return yield* handler(input, legacyCall)
  })
