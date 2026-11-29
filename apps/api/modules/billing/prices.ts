import type { SubscriptionPlan } from '@tamery/shared/permissions'

import { env } from '~/env'

const PRICE_IDS = {
  pro: {
    monthly: env.STRIPE_PRO_MONTH_PRICE_ID,
    yearly: env.STRIPE_PRO_ANNUAL_PRICE_ID,
  },
  team: {
    monthly: env.STRIPE_TEAM_MONTH_PRICE_ID,
    yearly: env.STRIPE_TEAM_ANNUAL_PRICE_ID,
  },
}

export const stripePrices = {
  getId: (plan: SubscriptionPlan, period: 'monthly' | 'yearly') =>
    PRICE_IDS[plan][period] ?? null,
  getPlan: (priceId: string): SubscriptionPlan | null =>
    (['pro', 'team'] as const).find((plan) =>
      Object.values(PRICE_IDS[plan]).includes(priceId)
    ) ?? null,
}
