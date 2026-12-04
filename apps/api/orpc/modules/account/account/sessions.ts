import { AccountRpcs } from '~/modules/account/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const sessions = orpc
  .use(authMiddleware)
  .effect(function* sessionsHandler() {
    const handler = yield* AccountRpcs.accessHandler('ListSessions')
    return yield* handler(undefined, legacyCall)
  })
