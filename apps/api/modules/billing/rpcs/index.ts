import { RpcGroup } from 'effect/rpc'

import { RequestLog } from '../../../rpc/middleware'
import { AddSeat } from './add-seat'
import { GetCredits } from './get-credits'
import { GetUsage } from './get-usage'
import { ListInvoices } from './list-invoices'
import { ListSeats } from './list-seats'
import { ListSubscriptions } from './list-subscriptions'
import { OpenBillingPortal } from './open-billing-portal'
import { RecordUsage } from './record-usage'
import { RemoveSeat } from './remove-seat'
import { SetAutoTopUp } from './set-auto-top-up'
import { TopUpCredits } from './top-up-credits'
import { UpgradeSubscription } from './upgrade-subscription'

export const BillingRpcs = RpcGroup.make(
  GetCredits,
  SetAutoTopUp,
  TopUpCredits,
  ListInvoices,
  OpenBillingPortal,
  ListSubscriptions,
  AddSeat,
  ListSeats,
  RemoveSeat,
  UpgradeSubscription,
  GetUsage,
  RecordUsage
).middleware(RequestLog)
