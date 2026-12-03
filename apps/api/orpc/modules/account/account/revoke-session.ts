import { AccountRpcs, RevokeSession } from '~/modules/account/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const revokeSession = orpc
  .use(authMiddleware)
  .input(RevokeSession.payloadSchema)
  .effect(function* revokeSessionHandler({ input }) {
    const handler = yield* AccountRpcs.accessHandler('RevokeSession')
    return yield* handler(input, legacyCall)
  })
