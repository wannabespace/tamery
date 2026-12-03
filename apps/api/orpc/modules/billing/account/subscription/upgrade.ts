import { BillingRpcs } from '~/modules/billing/rpcs'
import { UpgradeSubscription } from '~/modules/billing/rpcs/upgrade-subscription'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const upgrade = orpc
  .use(authMiddleware)
  .input(UpgradeSubscription.payloadSchema)
  .effect(function* upgradeHandler({ input }) {
    const handler = yield* BillingRpcs.accessHandler('UpgradeSubscription')
    return yield* handler(input, legacyCall)
  })
