import { BillingRpcs } from '~/modules/billing/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const list = orpc.use(authMiddleware).effect(function* listHandler() {
  const handler = yield* BillingRpcs.accessHandler('ListSubscriptions')
  return yield* handler(undefined, legacyCall)
})
