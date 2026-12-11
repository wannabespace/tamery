import { useQuery } from '@tanstack/react-query'

import { rpc } from '~/core/api/rpc'
import type { AiProvider } from '~/core/user/ai-providers'
import { agentLimitsQuery } from '~/modules/chat/agent/agents'

import { readAgentLimits, readCredits, readKeyLimit } from './provider-limit'

/** WARN(contract): The first limit is the one the row shows. Only these kinds tell theirs: a Claude, OpenAI, Google or xAI key has none to read. */
export const useProviderLimits = (provider: AiProvider, isLocal: boolean) => {
  const { enabled, id, kind } = provider
  const agent = useQuery({
    ...agentLimitsQuery(
      enabled && isLocal ? provider.agentId : null,
      'refreshLimits'
    ),
    select: readAgentLimits,
  })
  const openrouter = useQuery(
    rpc.GetOpenRouterLimit.queryOptions({
      enabled: enabled && kind === 'openrouter',
      input: { id },
      meta: { silent: true },
      select: readKeyLimit,
    })
  )
  const tamery = useQuery(
    rpc.GetCredits.queryOptions({
      enabled: enabled && kind === 'tamery' && provider.status !== 'needs-plan',
      meta: { silent: true },
      select: readCredits,
    })
  )
  const query = [agent, openrouter, tamery].find(({ isEnabled }) => isEnabled)
  return query
    ? { isFetching: query.isFetching, limits: query.data ?? null }
    : null
}

export type ProviderLimitsState = NonNullable<
  ReturnType<typeof useProviderLimits>
>
