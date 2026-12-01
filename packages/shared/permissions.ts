import type { Rules } from 'permix'

import { FREE_SHARE_LIMIT } from './usage'

export type SubscriptionPlan = 'pro' | 'team'

// oxlint-disable-next-line typescript/consistent-type-definitions -- permix's Definition needs an index signature, which an interface lacks
export type Permissions = {
  ai: {
    chat: ['use']
    credits: ['buy']
    filter: ['unlimited']
    query: ['completeUnlimited', 'use']
  }
  mcp: ['unlimited']
  seed: ['unlimited']
  share: [{ name: 'create'; type: { count: number } }]
  workspace: ['create']
}

export const getPermissions = ({
  hasAiProvider,
  subscription,
}: {
  hasAiProvider: boolean
  subscription: { plan: SubscriptionPlan } | null
}): Rules<Permissions> => {
  const pro = !!subscription

  return {
    ai: {
      chat: { use: pro || hasAiProvider },
      credits: { buy: pro },
      filter: { unlimited: pro },
      query: { completeUnlimited: pro, use: pro },
    },
    mcp: { unlimited: pro },
    seed: { unlimited: pro },
    share: {
      create: pro || ((shares) => (shares?.count ?? 0) < FREE_SHARE_LIMIT),
    },
    workspace: { create: pro },
  }
}
