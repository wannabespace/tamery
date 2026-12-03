import { BillingRpcs } from '~/modules/billing/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const get = orpc.use(authMiddleware).effect(function* getHandler() {
  const handler = yield* BillingRpcs.accessHandler('GetCredits')
  return yield* handler(undefined, legacyCall)
})
