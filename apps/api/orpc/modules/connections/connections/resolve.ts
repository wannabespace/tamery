import {
  ConnectionsRpcs,
  ConnectionsResolvePayload,
} from '~/modules/connections/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const resolve = orpc
  .use(authMiddleware)
  .input(ConnectionsResolvePayload)
  .effect(function* resolveHandler({ input }) {
    const handler = yield* ConnectionsRpcs.accessHandler('ResolveConnection')
    return yield* handler(input, legacyCall)
  })
