import { topUpChargeCents } from '@tamery/shared/credits'
import type Stripe from 'stripe'

import { stripe } from '~/lib/stripe'

import { CREDITS_PAYMENT_KIND, credits } from '../../../credits'

// oxlint-disable-next-line tamery/no-comments
// `apps/api/SECRETS.md` lists these for the Stripe endpoint's setup.
export const CREDIT_PAYMENT_EVENTS = new Set<Stripe.Event.Type>([
  'charge.dispute.closed',
  'charge.dispute.created',
  'charge.refunded',
  'payment_intent.payment_failed',
  'payment_intent.succeeded',
])

const idOf = (value: string | { id: string } | null) =>
  typeof value === 'string' ? value : (value?.id ?? null)

const creditsIntent = (intent: Stripe.PaymentIntent) => {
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

// oxlint-disable-next-line tamery/no-comments
// Stripe may send a refund or dispute before the payment's success; failing it here makes Stripe send it again later.
const reverse = async (
  paymentIntentId: string | null,
  share: number,
  won = false
) => {
  if (
    !paymentIntentId ||
    (await credits.reverse(paymentIntentId, share, won))
  ) {
    return
  }
  const intent = await stripe?.paymentIntents.retrieve(paymentIntentId)
  if (intent?.metadata.kind === CREDITS_PAYMENT_KIND) {
    throw new Error(`AI credits payment ${paymentIntentId} is not credited yet`)
  }
}

export const creditPayments = async (event: Stripe.Event) => {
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
        throw new Error(
          `AI credits payment ${intent.id} received ${intent.amount_received} ${intent.currency}, not the charge for ${topUp.amount} credits`
        )
      }
      await credits.credit({
        ...topUp,
        paymentIntentId: intent.id,
        paymentMethodId: idOf(intent.payment_method),
      })
      break
    }
    case 'payment_intent.payment_failed': {
      const topUp = creditsIntent(event.data.object)
      if (topUp?.attemptId) {
        await credits.failAutoTopUp(topUp.userId, topUp.attemptId)
      }
      break
    }
    case 'charge.refunded': {
      const charge = event.data.object
      await reverse(
        idOf(charge.payment_intent),
        charge.amount_refunded / charge.amount
      )
      break
    }
    case 'charge.dispute.created': {
      const dispute = event.data.object
      // oxlint-disable-next-line tamery/no-comments
      // Stripe may replay this after the dispute was won, or send it after its close: the live status decides.
      const current = await stripe?.disputes.retrieve(dispute.id)
      if (current?.status !== 'won') {
        await reverse(idOf(dispute.payment_intent), 1)
      }
      break
    }
    case 'charge.dispute.closed': {
      const dispute = event.data.object
      if (dispute.status !== 'won' || !stripe) {
        break
      }
      const charge = await stripe.charges.retrieve(idOf(dispute.charge) ?? '')
      await reverse(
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
}
