import type { GetOpenRouterLimit } from '@tamery/api-contract/ai/get-open-router-limit'
import type { GetCredits } from '@tamery/api-contract/billing/get-credits'
import { addMonths } from 'date-fns'
import type { Rpc } from 'effect/rpc'

import { formatDollars } from '~/modules/account/format-dollars'
import type { AgentLimit } from '~/modules/chat/agent/agents'

export interface ProviderLimit {
  label: string
  resetsAt: number | null
  text: string
  used: number | null
}

export const isLimitReached = ({ used }: ProviderLimit) =>
  used !== null && used >= 100

export const readAgentLimits = (limits: AgentLimit[]): ProviderLimit[] =>
  limits
    .toSorted(
      (a, b) => b.used - a.used || (b.resetsAt ?? 0) - (a.resetsAt ?? 0)
    )
    .map((limit) => ({ ...limit, text: `${Math.floor(limit.used)}% used` }))

export const readKeyLimit = ({
  limit,
  spentThisMonth,
}: Rpc.Success<typeof GetOpenRouterLimit>): ProviderLimit[] => {
  if (!limit) {
    return [
      {
        label: 'Spent',
        resetsAt: null,
        text: `${formatDollars(spentThisMonth)} this month`,
        used: null,
      },
    ]
  }
  const spent = limit.total - limit.remaining
  return [
    {
      label: 'Key limit',
      resetsAt: null,
      text: `${formatDollars(spent)} of ${formatDollars(limit.total)}`,
      used: limit.remaining > 0 ? (spent / limit.total) * 100 : 100,
    },
  ]
}

export const readCredits = ({
  balance,
  included,
}: Rpc.Success<typeof GetCredits>): ProviderLimit[] => {
  const plan = {
    label: 'Included',
    resetsAt: addMonths(included.since, 1).getTime(),
    text: `${formatDollars(included.spent)} of ${formatDollars(included.budget)}`,
    used: (included.spent / included.budget) * 100,
  }
  const credits = {
    label: 'Balance',
    resetsAt: null,
    text: `${formatDollars(balance)} left`,
    used: null,
  }
  return plan.used >= 100 && balance > 0 ? [credits, plan] : [plan, credits]
}
