import { Layer } from 'effect'

import { addSeatHandler } from './add-seat'
import { getCreditsHandler } from './get-credits'
import { getUsageHandler } from './get-usage'
import { listInvoicesHandler } from './list-invoices'
import { listSeatsHandler } from './list-seats'
import { listSubscriptionsHandler } from './list-subscriptions'
import { openBillingPortalHandler } from './open-billing-portal'
import { recordUsageHandler } from './record-usage'
import { removeSeatHandler } from './remove-seat'
import { setAutoTopUpHandler } from './set-auto-top-up'
import { topUpCreditsHandler } from './top-up-credits'
import { upgradeSubscriptionHandler } from './upgrade-subscription'

export const billingHandlers = Layer.mergeAll(
  addSeatHandler,
  getCreditsHandler,
  getUsageHandler,
  listInvoicesHandler,
  listSeatsHandler,
  listSubscriptionsHandler,
  openBillingPortalHandler,
  recordUsageHandler,
  removeSeatHandler,
  setAutoTopUpHandler,
  topUpCreditsHandler,
  upgradeSubscriptionHandler
)
