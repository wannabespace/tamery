import {
  BillingRpcs,
  SubscriptionBillingPortalPayload,
} from '~/modules/billing/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const billingPortal = orpc
  .use(authMiddleware)
  .input(SubscriptionBillingPortalPayload)
  .effect(function* billingPortalHandler({ input }) {
    const handler = yield* BillingRpcs.accessHandler('OpenBillingPortal')
    return yield* handler(input, legacyCall)
  })
