import { users } from '@tamery/db/schema'
import { CREDIT_TOP_UP, topUpChargeCents } from '@tamery/shared/credits'
import {
  AutoTopUpNeedsCard,
  StripeNotConfigured,
} from '@tamery/shared/errors/billing'
import {
  BadRequest,
  Forbidden,
  InternalError,
  NotFound,
} from '@tamery/shared/errors/http'
import { eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { ApiConfig } from '~/platform/config'
import { Db } from '~/platform/db'
import { Stripe } from '~/platform/stripe'
import { CurrentSession } from '~/rpc/context'
import { permissions, requirePermission } from '~/rpc/permissions'

import { checkBillingDestinations } from './billing-destination'
import { Credits, CREDITS_PAYMENT_KIND } from './credits'
import { getStripeCustomerId } from './customer'
import { BillingRpcs } from './rpcs'
import { Subscriptions } from './subscription'
import { Usage } from './usage'

export const billingHandlers = BillingRpcs.toLayer(
  Effect.gen(function* makeBillingHandlers() {
    const config = yield* ApiConfig
    const credits = yield* Credits
    const db = yield* Db
    const stripe = yield* Stripe
    const subscriptions = yield* Subscriptions
    const usage = yield* Usage

    return BillingRpcs.of({
      GetCredits: () =>
        Effect.andThen(CurrentSession, ({ user }) => credits.get(user.id)),
      SetAutoTopUp: (input) =>
        Effect.gen(function* setAutoTopUp() {
          const { user } = yield* CurrentSession
          if (
            input.enabled &&
            !(yield* permissions.checkOrDie('ai.credits.buy'))
          ) {
            return yield* new Forbidden({
              message:
                'Auto top-up needs a Pro plan; you can still turn it off.',
            })
          }
          const { autoTopUp } = yield* credits.get(user.id)
          const settings = {
            amount:
              input.amount ?? autoTopUp.amount ?? CREDIT_TOP_UP.autoTopUpAmount,
            enabled: input.enabled ?? autoTopUp.enabled,
            threshold:
              input.threshold ??
              autoTopUp.threshold ??
              CREDIT_TOP_UP.autoTopUpThreshold,
          }
          if (settings.threshold >= settings.amount) {
            return yield* new BadRequest({
              message: 'The threshold must be under the amount added.',
            })
          }
          const saved = yield* credits.setAutoTopUp(user.id, settings)
          if (!saved) {
            return yield* new AutoTopUpNeedsCard()
          }
          return saved
        }),
      TopUpCredits: (input) =>
        Effect.gen(function* topUp() {
          const { user } = yield* CurrentSession
          yield* checkBillingDestinations(input.cancelUrl, input.successUrl)
          yield* requirePermission('ai.credits.buy')
          if (!stripe) {
            return yield* new StripeNotConfigured()
          }
          const customer = yield* getStripeCustomerId(db, stripe, user.id)
          const session = yield* Effect.promise(() =>
            stripe.checkout.sessions.create({
              cancel_url: input.cancelUrl,
              customer,
              line_items: [
                {
                  price_data: {
                    currency: 'usd',
                    product_data: {
                      name: `Tamery AI credits, including a ${CREDIT_TOP_UP.fee * 100}% fee`,
                    },
                    unit_amount: topUpChargeCents(input.amount),
                  },
                  quantity: 1,
                },
              ],
              invoice_creation: { enabled: true },
              mode: 'payment',
              payment_intent_data: {
                metadata: {
                  amount: String(input.amount),
                  kind: CREDITS_PAYMENT_KIND,
                  userId: user.id,
                },
                setup_future_usage: 'off_session',
              },
              success_url: input.successUrl,
            })
          )
          if (!session.url) {
            return yield* new InternalError({
              message: 'Failed to create checkout session',
            })
          }
          return { url: session.url }
        }),
      ListInvoices: () =>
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
        }),
      OpenBillingPortal: (input) =>
        Effect.gen(function* billingPortal() {
          const session = yield* CurrentSession
          yield* checkBillingDestinations(input.returnUrl)
          if (!stripe) {
            return yield* new StripeNotConfigured()
          }
          const [user] = yield* db
            .select()
            .from(users)
            .where(eq(users.id, session.user.id))
            .limit(1)
          const customer = user?.stripeCustomerId
          if (!(user && customer)) {
            return yield* new NotFound({ message: 'No customer found' })
          }
          const subscription = input.changePlan
            ? yield* subscriptions.get(user.id)
            : null
          const portalSession = yield* Effect.promise(() =>
            stripe.billingPortal.sessions.create({
              ...(config.STRIPE_PORTAL_CONFIGURATION_ID && {
                configuration: config.STRIPE_PORTAL_CONFIGURATION_ID,
              }),
              customer,
              return_url: input.returnUrl,
              ...(subscription?.userId === user.id &&
                subscription.stripeSubscriptionId && {
                  flow_data: {
                    subscription_update: {
                      subscription: subscription.stripeSubscriptionId,
                    },
                    type: 'subscription_update',
                  },
                }),
            })
          )
          return { url: portalSession.url }
        }),
      ListSubscriptions: () =>
        Effect.andThen(CurrentSession, ({ user }) =>
          subscriptions.list(user.id)
        ),
      AddSeat: ({ email }) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          subscriptions.seats.add(user, email)
        ),
      ListSeats: () =>
        Effect.andThen(CurrentSession, ({ user }) =>
          subscriptions.seats.list(user.id)
        ),
      RemoveSeat: ({ id }) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          subscriptions.seats.remove(user.id, id)
        ),
      UpgradeSubscription: (input) =>
        Effect.gen(function* upgrade() {
          const { user } = yield* CurrentSession
          yield* checkBillingDestinations(input.cancelUrl, input.successUrl)
          return yield* subscriptions.checkout(user.id, input)
        }),
      GetUsage: () =>
        Effect.gen(function* getUsage() {
          const { user } = yield* CurrentSession
          const [complete, filters, mcp] = yield* Effect.all(
            [
              usage.get(user.id, 'complete'),
              usage.get(user.id, 'filters'),
              usage.get(user.id, 'mcp'),
            ],
            { concurrency: 'unbounded' }
          )
          return { complete, filters, mcp }
        }),
      RecordUsage: ({ feature }) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          usage.record(user.id, feature)
        ),
    })
  })
)
