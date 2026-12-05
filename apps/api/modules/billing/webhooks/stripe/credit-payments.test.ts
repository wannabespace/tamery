import { beforeEach, expect, mock, test } from 'bun:test'

import { topUpChargeCents } from '@tamery/shared/billing/credits'
import { Context, Effect } from 'effect'
import type StripeClient from 'stripe'

let userExists = true
const credit = mock(() => Effect.sync(() => userExists))
const hasUser = mock(() => Effect.sync(() => userExists))
const failAutoTopUp = mock(() => Effect.void)
let credited = true
const reverse = mock(() => Effect.sync(() => credited))

const retrieveIntent = mock(() =>
  Promise.resolve({ metadata: { kind: 'ai_credits' } })
)
const retrieveCharge = mock(() =>
  Promise.resolve({ amount: 1050, amount_refunded: 525 })
)
const createRefund = mock(() => Promise.resolve({}))
let disputeStatus = 'needs_response'
const retrieveDispute = mock(() => Promise.resolve({ status: disputeStatus }))
const stripe = {
  charges: { retrieve: retrieveCharge },
  disputes: { retrieve: retrieveDispute },
  paymentIntents: { retrieve: retrieveIntent },
  refunds: { create: createRefund },
}

const { Credits } = await import('../../credits')
const { creditPayments: handle } = await import('./credit-payments')
const creditPayments = (event: StripeClient.Event) =>
  Effect.runPromiseWith(
    Context.make(Credits, { credit, failAutoTopUp, hasUser, reverse } as never)
  )(handle(event, stripe as never))

const event = (type: StripeClient.Event.Type, object: object) =>
  ({ data: { object }, type }) as unknown as StripeClient.Event

const intent = (overrides: object = {}) => ({
  amount_received: topUpChargeCents(10),
  currency: 'usd',
  id: 'pi_1',
  metadata: { amount: '10', kind: 'ai_credits', userId: 'user-1' },
  payment_method: 'pm_card',
  ...overrides,
})

beforeEach(() => {
  credit.mockClear()
  createRefund.mockClear()
  failAutoTopUp.mockClear()
  reverse.mockClear()
  credited = true
  userExists = true
})

test('a paid top-up credits what was bought, with its card', async () => {
  await creditPayments(event('payment_intent.succeeded', intent()))

  expect(credit).toHaveBeenCalledWith({
    amount: 10,
    attemptId: null,
    paymentIntentId: 'pi_1',
    paymentMethodId: 'pm_card',
    userId: 'user-1',
  })
  expect(createRefund).not.toHaveBeenCalled()
})

test('a top-up for a deleted account is refunded, and its refund needs no credit', async () => {
  userExists = false
  credited = false
  retrieveIntent.mockResolvedValueOnce(intent() as never)

  await creditPayments(event('payment_intent.succeeded', intent()))
  await creditPayments(
    event('charge.refunded', {
      amount: 1050,
      amount_refunded: 1050,
      payment_intent: 'pi_1',
    })
  )

  expect(createRefund).toHaveBeenCalledWith(
    { payment_intent: 'pi_1' },
    { idempotencyKey: 'refund-pi_1' }
  )
})

test('a payment that received less than the charge credits nothing', async () => {
  await expect(
    creditPayments(
      event('payment_intent.succeeded', intent({ amount_received: 100 }))
    )
  ).rejects.toThrow('received 100 usd')
  await expect(
    creditPayments(
      event('payment_intent.succeeded', intent({ currency: 'eur' }))
    )
  ).rejects.toThrow('eur')
  expect(credit).not.toHaveBeenCalled()
})

test('a payment that is not for credits is ignored', async () => {
  await creditPayments(
    event('payment_intent.succeeded', intent({ metadata: { kind: 'other' } }))
  )

  expect(credit).not.toHaveBeenCalled()
})

const failed = (lastPaymentError: object | null) =>
  creditPayments(
    event(
      'payment_intent.payment_failed',
      intent({
        last_payment_error: lastPaymentError,
        metadata: {
          amount: '10',
          attemptId: 'attempt-1',
          kind: 'ai_credits',
          userId: 'user-1',
        },
      })
    )
  )

test('a failed automatic top-up ends its attempt, and only a decline turns auto top-up off', async () => {
  await failed({ type: 'card_error' })
  await failed({ type: 'api_error' })

  expect(failAutoTopUp.mock.calls).toEqual([
    ['user-1', 'attempt-1', true],
    ['user-1', 'attempt-1', false],
  ] as never)
})

test('a refund takes back its share and a dispute the whole top-up', async () => {
  await creditPayments(
    event('charge.refunded', {
      amount: 1050,
      amount_refunded: 525,
      payment_intent: 'pi_1',
    })
  )
  await creditPayments(
    event('charge.dispute.created', {
      id: 'dp_1',
      payment_intent: { id: 'pi_2' },
    })
  )

  expect(reverse.mock.calls).toEqual([
    ['pi_1', 0.5, false],
    ['pi_2', 1, false],
  ] as never)
})

test('a refund before the payment is credited fails so Stripe sends it again', async () => {
  credited = false
  const refund = event('charge.refunded', {
    amount: 1050,
    amount_refunded: 1050,
    payment_intent: 'pi_1',
  })

  retrieveIntent.mockResolvedValueOnce(intent() as never)
  await expect(creditPayments(refund)).rejects.toThrow('not credited yet')
  retrieveIntent.mockResolvedValueOnce({ metadata: { kind: 'other' } })
  await creditPayments(refund)
})

test('a won dispute or a closed inquiry gives back what was not refunded', async () => {
  for (const status of ['lost', 'won', 'warning_closed']) {
    // oxlint-disable-next-line no-await-in-loop -- events arrive in order
    await creditPayments(
      event('charge.dispute.closed', {
        charge: 'ch_1',
        payment_intent: 'pi_1',
        status,
      })
    )
  }

  expect(retrieveCharge).toHaveBeenCalledWith('ch_1')
  expect(reverse.mock.calls).toEqual([
    ['pi_1', 0.5, true],
    ['pi_1', 0.5, true],
  ] as never)
})

test('a dispute created again after it was won or the inquiry closed takes nothing back', async () => {
  for (const status of ['won', 'warning_closed']) {
    disputeStatus = status
    // oxlint-disable-next-line no-await-in-loop -- events arrive in order
    await creditPayments(
      event('charge.dispute.created', {
        id: 'dp_1',
        payment_intent: { id: 'pi_1' },
      })
    )
  }
  disputeStatus = 'needs_response'

  expect(reverse).not.toHaveBeenCalled()
})

test('a dispute closed while its creation was handled gives back what the creation took', async () => {
  retrieveDispute
    .mockResolvedValueOnce({ status: 'needs_response' })
    .mockResolvedValueOnce({ status: 'won' })

  await creditPayments(
    event('charge.dispute.created', {
      charge: 'ch_1',
      id: 'dp_1',
      payment_intent: 'pi_1',
    })
  )

  expect(reverse.mock.calls).toEqual([
    ['pi_1', 1, false],
    ['pi_1', 0.5, true],
  ] as never)
})
