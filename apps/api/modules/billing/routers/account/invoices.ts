import { users } from '@tamery/db/schema'
import { NotFound } from '@tamery/shared/errors/http'
import { eq } from 'drizzle-orm'
import { Effect } from 'effect'
import type StripeClient from 'stripe'

import { Db } from '~/platform/db'
import { Stripe } from '~/platform/stripe'
import { CurrentSession } from '~/rpc/context'

export type InvoiceStatus = Extract<StripeClient.Invoice.Status, string>

export const invoices = Effect.fn(function* invoices() {
  const session = yield* CurrentSession
  const db = yield* Db
  const [user] = yield* db
    .select()
    .from(users)
    .where(eq(users.id, session.user.id))

  if (!user) {
    return yield* new NotFound({ message: 'User not found' })
  }

  const stripe = yield* Stripe
  const customer = user.stripeCustomerId

  if (!(stripe && customer)) {
    return []
  }

  const invoiceList = yield* Effect.promise(() =>
    stripe.invoices
      .list({ customer, limit: 100 })
      .autoPagingToArray({ limit: 1000 })
  )

  return invoiceList.map((invoice) => ({
    amount: invoice.amount_paid,
    createdAt: new Date(invoice.created * 1000),
    id: invoice.id,
    status: invoice.status as InvoiceStatus | null,
    url: invoice.hosted_invoice_url,
  }))
})
