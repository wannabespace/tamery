import { BillingRpcs, SubscriptionUpgradePayload } from '~/modules/billing/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const upgrade = orpc
  .use(authMiddleware)
  .input(SubscriptionUpgradePayload)
  .effect(function* upgradeHandler({ input }) {
    const handler = yield* BillingRpcs.accessHandler('UpgradeSubscription')
    return yield* handler(input, legacyCall)
  })
