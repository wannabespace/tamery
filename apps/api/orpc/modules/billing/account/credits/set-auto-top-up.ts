import { BillingRpcs } from '~/modules/billing/rpcs'
import { SetAutoTopUp } from '~/modules/billing/rpcs/set-auto-top-up'
import { legacyCall, orpc, permissionsMiddleware } from '~/orpc'

export const setAutoTopUp = orpc
  .use(permissionsMiddleware)
  .input(SetAutoTopUp.payloadSchema)
  .effect(function* setAutoTopUpHandler({ input }) {
    const handler = yield* BillingRpcs.accessHandler('SetAutoTopUp')
    return yield* handler(input, legacyCall)
  })
