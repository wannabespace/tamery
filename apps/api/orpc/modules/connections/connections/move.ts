import {
  ConnectionsRpcs,
  ConnectionsMovePayload,
} from '~/modules/connections/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const move = orpc
  .use(authMiddleware)
  .input(ConnectionsMovePayload)
  .effect(function* moveHandler({ input }) {
    const handler = yield* ConnectionsRpcs.accessHandler('MoveConnection')
    return yield* handler(input, legacyCall)
  })
