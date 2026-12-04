import { BillingRpcs } from '~/modules/billing/rpcs'
import { TopUpCredits } from '~/modules/billing/rpcs/top-up-credits'
import { legacyCall, orpc, permissionsMiddleware } from '~/orpc'

export const topUp = orpc
  .use(permissionsMiddleware)
  .input(TopUpCredits.payloadSchema)
  .effect(function* topUpHandler({ input }) {
    const handler = yield* BillingRpcs.accessHandler('TopUpCredits')
    return yield* handler(input, legacyCall)
  })
