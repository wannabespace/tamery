export const PRO_PRICE_USD = { monthly: 15, yearly: 150 } as const

export const PRO_TRIAL_DAYS = 7

export const PRO_INCLUDED_AI_USD = 5

export const CREDIT_TOP_UP = {
  amounts: [10, 25, 50, 100],
  autoTopUpAmount: 20,
  autoTopUpThreshold: 5,
  fee: 0.05,
  max: 1000,
  min: 10,
} as const

export const topUpChargeCents = (credits: number) =>
  Math.round(credits * (1 + CREDIT_TOP_UP.fee) * 100)

// oxlint-disable-next-line tamery/no-comments
// The app matches this text to offer Add credits.
export const AI_BUDGET_SPENT_MESSAGE =
  "You've used this month's included AI budget and your credits. Add credits or turn on auto top-up to keep going."

// oxlint-disable-next-line tamery/no-comments
// TOO_MANY_REQUESTS also answers the free plan's weekly limit, so only the message tells a spent budget.
export const isBudgetSpent = (error: Error) =>
  error.message === AI_BUDGET_SPENT_MESSAGE
