import { BillingRpcs, CreditsTopUpPayload } from '~/modules/billing/rpcs'
import { legacyCall, orpc, permissionsMiddleware } from '~/orpc'

export const topUp = orpc
  .use(permissionsMiddleware)
  .input(CreditsTopUpPayload)
  .effect(function* topUpHandler({ input }) {
    const handler = yield* BillingRpcs.accessHandler('TopUpCredits')
    return yield* handler(input, legacyCall)
  })
