import { BillingRpcs } from '@tamery/api-contract/billing'
import { CurrentSession } from '@tamery/api-contract/context'
import { users } from '@tamery/db/schema'
import { NotFound } from '@tamery/shared/errors/http'
import { eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { Db } from '~/platform/db'
import { Stripe } from '~/platform/stripe'

export const listInvoicesHandler = BillingRpcs.toLayerHandler(
  'ListInvoices',
  Effect.gen(function* makeListInvoices() {
    const db = yield* Db
    const stripe = yield* Stripe
    return () =>
      Effect.gen(function* invoices() {
        const session = yield* CurrentSession
        const [user] = yield* db
          .select()
          .from(users)
          .where(eq(users.id, session.user.id))
        if (!user) {
          return yield* new NotFound({ message: 'User not found' })
        }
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
          status: invoice.status,
          url: invoice.hosted_invoice_url,
        }))
      }).pipe(Db.orDie)
  })
)
