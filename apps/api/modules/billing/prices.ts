import type { SubscriptionPlan } from '@tamery/shared/billing/permissions'

import type { ApiConfig } from '~/platform/config'

export const stripePrices = (config: ApiConfig['Service']) => {
  const priceIds = {
    pro: {
      monthly: config.STRIPE_PRO_MONTH_PRICE_ID,
      yearly: config.STRIPE_PRO_ANNUAL_PRICE_ID,
    },
    team: {
      monthly: config.STRIPE_TEAM_MONTH_PRICE_ID,
      yearly: config.STRIPE_TEAM_ANNUAL_PRICE_ID,
    },
  }
  return {
    getId: (plan: SubscriptionPlan, period: 'monthly' | 'yearly') =>
      priceIds[plan][period] ?? null,
    getPlan: (priceId: string): SubscriptionPlan | null =>
      (['pro', 'team'] as const).find((plan) =>
        Object.values(priceIds[plan]).includes(priceId)
      ) ?? null,
  }
}
