import { users } from '@tamery/db/schema'
import { eq } from 'drizzle-orm'
import { Effect } from 'effect'
import type StripeClient from 'stripe'

import { authMiddleware, orpc } from '~/orpc'
import { Db } from '~/platform/db'
import { Stripe } from '~/platform/stripe'

export type InvoiceStatus = Extract<StripeClient.Invoice.Status, string>

export const invoices = orpc
  .use(authMiddleware)
  .errors({
    NOT_FOUND: { message: 'User not found' },
  })
  .effect(function* invoicesHandler({ context, errors }) {
    const db = yield* Db
    const [user] = yield* db
      .select()
      .from(users)
      .where(eq(users.id, context.user.id))

    if (!user) {
      return yield* Effect.fail(errors.NOT_FOUND())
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
