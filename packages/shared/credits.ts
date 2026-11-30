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

export const aiErrorStatus = {
  AI_BUDGET_SPENT: 429,
  MODEL_UNAVAILABLE: 422,
  NO_AI_PROVIDER: 403,
}

export const aiBudgetErrors = {
  AI_BUDGET_SPENT: {
    message:
      "You've used this month's included AI budget and your credits. Add credits or turn on auto top-up to keep going.",
  },
  NO_AI_PROVIDER: {
    message:
      'None of your AI providers can answer here. Turn one on or add one in Settings → Providers, or buy Tamery credits.',
  },
} as const
