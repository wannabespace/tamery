import { expect, test } from 'bun:test'

import {
  isLimitReached,
  readAgentLimits,
  readCredits,
  readKeyLimit,
} from './provider-limit'

const since = new Date(2026, 11, 3)
const resetsAt = new Date(Date.UTC(2027, 0, 3))
const getCredits = (spent: number, balance: number) =>
  readCredits({
    autoTopUp: {
      amount: null,
      enabled: false,
      failedAt: null,
      threshold: null,
    },
    balance,
    included: { budget: 5, resetsAt, since, spent },
    topUps: [],
  }).map((limit) => ({ ...limit, isReached: isLimitReached(limit) }))

test('the plan’s included AI shows first, until only the balance is left, resetting when the server says', () => {
  expect(getCredits(2, 18.4)[0]).toMatchObject({ label: 'Included', used: 40 })
  expect(getCredits(5, 18.4)[0]).toMatchObject({
    isReached: false,
    text: '$18.40 left',
  })
  expect(getCredits(5, 0)[0]).toMatchObject({
    isReached: true,
    label: 'Included',
    resetsAt: resetsAt.getTime(),
  })
})

test('an OpenRouter key shows its limit, or its spend with none', () => {
  expect(
    readKeyLimit({ limit: { remaining: 4, total: 10 }, spentThisMonth: 9 })
  ).toMatchObject([{ text: '$6.00 of $10.00', used: 60 }])
  expect(readKeyLimit({ limit: null, spentThisMonth: 3.27 })).toMatchObject([
    { text: '$3.27 this month', used: null },
  ])
  expect(
    readKeyLimit({ limit: { remaining: 0, total: 0 }, spentThisMonth: 0 }).map(
      isLimitReached
    )
  ).toEqual([true])
})

test('of two limits reached, the one that keeps the agent waiting shows first', () => {
  const limits = readAgentLimits([
    { label: '5-hour limit', resetsAt: 1000, used: 100 },
    { label: 'Weekly limit', resetsAt: 9000, used: 100 },
    { label: 'Spend limit', resetsAt: 10_000, used: 99.9 },
  ])

  expect(limits.map(({ label }) => label)).toEqual([
    'Weekly limit',
    '5-hour limit',
    'Spend limit',
  ])
  expect(limits.at(-1)?.text).toBe('99% used')
})
