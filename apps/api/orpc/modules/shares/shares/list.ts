import { SharesRpcs } from '~/modules/shares/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const list = orpc.use(authMiddleware).effect(function* listHandler() {
  const handler = yield* SharesRpcs.accessHandler('ListShares')
  return yield* handler(undefined, legacyCall)
})
