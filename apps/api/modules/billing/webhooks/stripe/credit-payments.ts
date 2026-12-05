import { topUpChargeCents } from '@tamery/shared/billing/credits'
import { Effect } from 'effect'
import type StripeClient from 'stripe'

import { Credits, CREDITS_PAYMENT_KIND } from '../../credits'

// WARN(sync): Keep in sync with the Stripe endpoint's events in `apps/api/SECRETS.md`.
export const CREDIT_PAYMENT_EVENTS = new Set<StripeClient.Event.Type>([
  'charge.dispute.closed',
  'charge.dispute.created',
  'charge.refunded',
  'payment_intent.payment_failed',
  'payment_intent.succeeded',
])

const GIVEN_BACK_DISPUTES = new Set<StripeClient.Dispute.Status>([
  'warning_closed',
  'won',
])

function getId(value: string | { id: string }): string
function getId(value: string | { id: string } | null): string | null
function getId(value: string | { id: string } | null) {
  return typeof value === 'string' ? value : (value?.id ?? null)
}

const creditsIntent = (intent: StripeClient.PaymentIntent) => {
  const { attemptId, kind, userId } = intent.metadata
  const amount = Number(intent.metadata.amount)
  if (kind !== CREDITS_PAYMENT_KIND) {
    return null
  }
  if (!(userId && amount > 0)) {
    throw new Error(`AI credits payment ${intent.id} has no user or amount`)
  }
  return { amount, attemptId: attemptId ?? null, userId }
}

export const creditPayments = Effect.fn(function* creditPayments(
  event: StripeClient.Event,
  stripe: StripeClient
) {
  const credits = yield* Credits

  // WARN(race): Stripe may send a refund or dispute before the payment's success, and failing it here makes Stripe retry.
  const reverse = Effect.fn(function* reverse(
    paymentIntentId: string | null,
    share: number,
    won = false
  ) {
    if (
      !paymentIntentId ||
      (yield* credits.reverse(paymentIntentId, share, won))
    ) {
      return
    }
    const topUp = creditsIntent(
      yield* Effect.promise(() =>
        stripe.paymentIntents.retrieve(paymentIntentId)
      )
    )
    if (topUp && (yield* credits.hasUser(topUp.userId))) {
      return yield* Effect.fail(
        new Error(`AI credits payment ${paymentIntentId} is not credited yet`)
      )
    }
  })

  const giveBack = Effect.fn(function* giveBack(dispute: StripeClient.Dispute) {
    const charge = yield* Effect.promise(() =>
      stripe.charges.retrieve(getId(dispute.charge))
    )
    yield* reverse(
      getId(dispute.payment_intent),
      charge.amount_refunded / charge.amount,
      true
    )
  })

  switch (event.type) {
    case 'payment_intent.succeeded': {
      const intent = event.data.object
      const topUp = creditsIntent(intent)
      if (!topUp) {
        return
      }
      if (
        intent.currency !== 'usd' ||
        intent.amount_received !== topUpChargeCents(topUp.amount)
      ) {
        return yield* Effect.fail(
          new Error(
            `AI credits payment ${intent.id} received ${intent.amount_received} ${intent.currency}, not the charge for ${topUp.amount} credits`
          )
        )
      }
      const credited = yield* credits.credit({
        ...topUp,
        paymentIntentId: intent.id,
        paymentMethodId: getId(intent.payment_method),
      })
      if (!credited) {
        yield* Effect.promise(() =>
          stripe.refunds.create(
            { payment_intent: intent.id },
            { idempotencyKey: `refund-${intent.id}` }
          )
        )
      }
      break
    }
    case 'payment_intent.payment_failed': {
      const intent = event.data.object
      const topUp = creditsIntent(intent)
      if (topUp?.attemptId) {
        yield* credits.failAutoTopUp(
          topUp.userId,
          topUp.attemptId,
          intent.last_payment_error?.type === 'card_error'
        )
      }
      break
    }
    case 'charge.refunded': {
      const charge = event.data.object
      yield* reverse(
        getId(charge.payment_intent),
        charge.amount_refunded / charge.amount
      )
      break
    }
    case 'charge.dispute.created': {
      const dispute = event.data.object
      const isGivenBack = Effect.promise(() =>
        stripe.disputes.retrieve(dispute.id)
      ).pipe(Effect.map(({ status }) => GIVEN_BACK_DISPUTES.has(status)))
      // WARN(race): Stripe may replay this after the dispute was closed, so the live status decides, read again after taking back in case the close won.
      if (yield* isGivenBack) {
        break
      }
      yield* reverse(getId(dispute.payment_intent), 1)
      if (yield* isGivenBack) {
        yield* giveBack(dispute)
      }
      break
    }
    case 'charge.dispute.closed': {
      const dispute = event.data.object
      if (GIVEN_BACK_DISPUTES.has(dispute.status)) {
        yield* giveBack(dispute)
      }
      break
    }
    default: {
      break
    }
  }
})
