import type { AgentFamily } from '@tamery/shared/ai/provider'
import { queryOptions, skipToken, useQuery } from '@tanstack/react-query'
import { Effect } from 'effect'

import { queryClient } from '~/core/api/query-client'
import { rpc } from '~/core/api/rpc'

type Acp = NonNullable<typeof window.electron>['acp']

export type AgentLimit = Awaited<ReturnType<Acp['limits']>>[number]

// WARN(engine): Rereading the login shell takes seconds, so only a check that found an agent missing rereads it.
export const unavailablePresetsQuery = queryOptions({
  queryFn: async ({ client, queryKey }): Promise<Record<string, string>> =>
    (await window.electron?.acp.detect(
      Object.keys(client.getQueryData<Record<string, string>>(queryKey) ?? {})
        .length > 0
    )) ?? {},
  queryKey: ['acp', 'detect'],
  throwOnError: false,
})

export const agentsQuery = queryOptions({
  queryFn: () => window.electron?.acp.agents() ?? Promise.resolve([]),
  queryKey: ['acp', 'agents'],
})

export const useLocalAgentIds = (
  aiProviders: readonly { enabled: boolean; kind: string }[]
) => {
  const needsAgents = aiProviders.some(
    ({ enabled, kind }) => enabled && kind === 'agent'
  )
  const { data, isError } = useQuery({
    ...agentsQuery,
    enabled: !!window.electron && needsAgents,
  })
  if (!window.electron) {
    return null
  }
  if (!needsAgents) {
    return []
  }
  return data?.map(({ id }) => id) ?? (isError ? [] : undefined)
}

// WARN(contract): `refreshLimits` starts the agent to ask it, so only Settings → AI does; both fill one entry, the stored limits first.
export const agentLimitsQuery = (
  agentId: string | null,
  read: 'limits' | 'refreshLimits' = 'limits'
) => {
  const queryKey = ['acp', 'limits', agentId]
  return queryOptions({
    queryFn:
      agentId === null
        ? skipToken
        : async ({ client }): Promise<AgentLimit[]> => {
            const stored = (await window.electron?.acp.limits(agentId)) ?? []
            if (read === 'limits') {
              return stored
            }
            if (stored.length > 0) {
              client.setQueryData(queryKey, stored)
            }
            return (await window.electron?.acp.refreshLimits(agentId)) ?? []
          },
    queryKey,
    refetchOnMount: 'always',
    throwOnError: false,
  })
}

export const addAgent = Effect.fn(function* addAgent(
  save: (acp: Acp) => ReturnType<Acp['add']>,
  { family, name }: { family: AgentFamily | null; name: string }
) {
  const acp = window.electron?.acp
  if (!acp) {
    return
  }
  const agents = yield* Effect.promise(() => save(acp))
  const added = agents?.at(-1)
  if (!agents || !added) {
    return agents
  }
  yield* Effect.promise(() =>
    rpc.AddAiProvider.call({
      agentId: added.id,
      family,
      kind: 'agent',
      name,
    })
  ).pipe(
    // WARN(security): A command the list never got would run code with no row to show or remove it.
    Effect.onError(() =>
      Effect.tryPromise(() => acp.remove(added.id)).pipe(Effect.ignore)
    )
  )
  queryClient.setQueryData(agentsQuery.queryKey, agents)
  return agents
})
