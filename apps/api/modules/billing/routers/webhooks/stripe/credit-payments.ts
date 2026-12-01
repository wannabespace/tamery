import { topUpChargeCents } from '@tamery/shared/credits'
import { Effect } from 'effect'
import type StripeClient from 'stripe'

import { Stripe } from '~/platform/stripe'

import { Credits, CREDITS_PAYMENT_KIND } from '../../../credits'

// WARN(sync): Keep in sync with the Stripe endpoint's events in `apps/api/SECRETS.md`.
export const CREDIT_PAYMENT_EVENTS = new Set<StripeClient.Event.Type>([
  'charge.dispute.closed',
  'charge.dispute.created',
  'charge.refunded',
  'payment_intent.payment_failed',
  'payment_intent.succeeded',
])

const idOf = (value: string | { id: string } | null) =>
  typeof value === 'string' ? value : (value?.id ?? null)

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

// WARN(race): Stripe may send a refund or dispute before the payment's success, and failing it here makes Stripe retry.
const reverse = Effect.fn(function* reverse(
  paymentIntentId: string | null,
  share: number,
  won = false
) {
  if (
    !paymentIntentId ||
    (yield* Effect.andThen(Credits, (credits) =>
      credits.reverse(paymentIntentId, share, won)
    ))
  ) {
    return
  }
  const stripe = yield* Stripe
  const intent = stripe
    ? yield* Effect.promise(() =>
        stripe.paymentIntents.retrieve(paymentIntentId)
      )
    : null
  if (intent?.metadata.kind === CREDITS_PAYMENT_KIND) {
    return yield* Effect.fail(
      new Error(`AI credits payment ${paymentIntentId} is not credited yet`)
    )
  }
})

export const creditPayments = Effect.fn(function* creditPayments(
  event: StripeClient.Event
) {
  const credits = yield* Credits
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
      yield* credits.credit({
        ...topUp,
        paymentIntentId: intent.id,
        paymentMethodId: idOf(intent.payment_method),
      })
      break
    }
    case 'payment_intent.payment_failed': {
      const topUp = creditsIntent(event.data.object)
      if (topUp?.attemptId) {
        yield* credits.failAutoTopUp(topUp.userId, topUp.attemptId)
      }
      break
    }
    case 'charge.refunded': {
      const charge = event.data.object
      yield* reverse(
        idOf(charge.payment_intent),
        charge.amount_refunded / charge.amount
      )
      break
    }
    case 'charge.dispute.created': {
      const dispute = event.data.object
      const stripe = yield* Stripe
      // WARN(race): Stripe may replay this after the dispute was won or closed, so the live status decides.
      const current = stripe
        ? yield* Effect.promise(() => stripe.disputes.retrieve(dispute.id))
        : null
      if (current?.status !== 'won') {
        yield* reverse(idOf(dispute.payment_intent), 1)
      }
      break
    }
    case 'charge.dispute.closed': {
      const dispute = event.data.object
      const stripe = yield* Stripe
      if (dispute.status !== 'won' || !stripe) {
        break
      }
      const charge = yield* Effect.promise(() =>
        stripe.charges.retrieve(idOf(dispute.charge) ?? '')
      )
      yield* reverse(
        idOf(dispute.payment_intent),
        charge.amount_refunded / charge.amount,
        true
      )
      break
    }
    default: {
      break
    }
  }
})
