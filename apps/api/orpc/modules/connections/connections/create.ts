import {
  ConnectionsRpcs,
  ConnectionsCreatePayload,
} from '~/modules/connections/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const create = orpc
  .use(authMiddleware)
  .input(ConnectionsCreatePayload)
  .effect(function* createHandler({ input }) {
    const handler = yield* ConnectionsRpcs.accessHandler('CreateConnection')
    return yield* handler(input, legacyCall)
  })
