import { BillingRpcs } from '~/modules/billing/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const invoices = orpc
  .use(authMiddleware)
  .effect(function* invoicesHandler() {
    const handler = yield* BillingRpcs.accessHandler('ListInvoices')
    return yield* handler(undefined, legacyCall)
  })
