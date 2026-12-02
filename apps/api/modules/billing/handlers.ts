import { credits } from './routers/account/credits'
import { invoices } from './routers/account/invoices'
import { subscription } from './routers/account/subscription'
import * as usage from './routers/usage'
import { BillingRpcs } from './rpcs'

export const billingHandlers = BillingRpcs.toLayer({
  'account.credits.get': credits.get,
  'account.credits.setAutoTopUp': credits.setAutoTopUp,
  'account.credits.topUp': credits.topUp,
  'account.invoices': invoices,
  'account.subscription.billingPortal': subscription.billingPortal,
  'account.subscription.list': subscription.list,
  'account.subscription.seats.add': subscription.seats.add,
  'account.subscription.seats.list': subscription.seats.list,
  'account.subscription.seats.remove': subscription.seats.remove,
  'account.subscription.upgrade': subscription.upgrade,
  'usage.get': usage.get,
  'usage.record': usage.record,
})
