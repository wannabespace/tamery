import { expect, it } from 'bun:test'

import { CREDIT_TOP_UP } from '@tamery/shared/credits'
import { Effect } from 'effect'

import {
  completionCost,
  filterCost,
  freeMonthCost,
  HEAVY,
  margin,
  MODELS,
  priced,
  proMonthCost,
  queryEditCost,
  topUpMargin,
  trialCost,
  TYPICAL,
} from './economics'

/** WARN: Raising a number here costs money: rethink the change, or raise it on purpose and say why in the commit. */
const BUDGET = {
  heaviestCompletionUsd: 0.012,
  heaviestFilterUsd: 0.045,
  heaviestQueryEditUsd: 0.37,
  heavyFreeMonthUsd: 13.5,
  heavyProMargin: { monthly: 0.58, yearly: 0.53 },
  smallestTopUpMargin: -0.015,
  typicalFreeMonthUsd: 1.25,
  typicalProMargin: { monthly: 0.6, yearly: 0.56 },
  typicalTrialUsd: 3,
}

it('prices every model the API calls, fallbacks too', async () => {
  const costs = await Effect.runPromise(
    Effect.all(
      MODELS.map((model) => priced(model, 1000, 1000)),
      { concurrency: 'unbounded' }
    )
  )
  for (const cost of costs) {
    expect(cost).toBeGreaterThan(0)
  }
})

it.each([
  ['typical', TYPICAL, BUDGET.typicalProMargin],
  ['heavy', HEAVY, BUDGET.heavyProMargin],
] as const)('keeps a %s Pro month its margin', async (_, use, budget) => {
  const { total } = await Effect.runPromise(proMonthCost(use))
  expect(margin('monthly', total)).toBeGreaterThanOrEqual(budget.monthly)
  expect(margin('yearly', total)).toBeGreaterThanOrEqual(budget.yearly)
})

it('holds the dearest single calls to the budget', async () => {
  expect(await Effect.runPromise(queryEditCost(HEAVY))).toBeLessThanOrEqual(
    BUDGET.heaviestQueryEditUsd
  )
  expect(await Effect.runPromise(filterCost(HEAVY))).toBeLessThanOrEqual(
    BUDGET.heaviestFilterUsd
  )
  expect(await Effect.runPromise(completionCost(HEAVY))).toBeLessThanOrEqual(
    BUDGET.heaviestCompletionUsd
  )
})

it('keeps a free account within the budget', async () => {
  expect(await Effect.runPromise(freeMonthCost(TYPICAL))).toBeLessThanOrEqual(
    BUDGET.typicalFreeMonthUsd
  )
  expect(await Effect.runPromise(freeMonthCost(HEAVY))).toBeLessThanOrEqual(
    BUDGET.heavyFreeMonthUsd
  )
})

it('keeps a typical trial within the budget', async () => {
  expect(await Effect.runPromise(trialCost(TYPICAL))).toBeLessThanOrEqual(
    BUDGET.typicalTrialUsd
  )
})

it('keeps the smallest top-up its margin', () => {
  expect(topUpMargin(CREDIT_TOP_UP.min)).toBeGreaterThanOrEqual(
    BUDGET.smallestTopUpMargin
  )
})
