import { BillingRpcs, OpenBillingPortal } from '~/modules/billing/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const billingPortal = orpc
  .use(authMiddleware)
  .input(OpenBillingPortal.payloadSchema)
  .effect(function* billingPortalHandler({ input }) {
    const handler = yield* BillingRpcs.accessHandler('OpenBillingPortal')
    return yield* handler(input, legacyCall)
  })
