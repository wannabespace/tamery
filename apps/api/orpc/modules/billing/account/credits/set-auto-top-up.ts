import { BillingRpcs, CreditsSetAutoTopUpPayload } from '~/modules/billing/rpcs'
import { legacyCall, orpc, permissionsMiddleware } from '~/orpc'

export const setAutoTopUp = orpc
  .use(permissionsMiddleware)
  .input(CreditsSetAutoTopUpPayload)
  .effect(function* setAutoTopUpHandler({ input }) {
    const handler = yield* BillingRpcs.accessHandler('SetAutoTopUp')
    return yield* handler(input, legacyCall)
  })
