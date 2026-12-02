import type { AgentFamily } from '@tamery/shared/ai-provider'
import { queryOptions, skipToken, useQuery } from '@tanstack/react-query'
import { Effect } from 'effect'

import { orpc } from '~/lib/orpc'
import { queryClient } from '~/lib/query-client'

type Acp = NonNullable<typeof window.electron>['acp']

export const unavailablePresetsQuery = queryOptions({
  queryFn: async (): Promise<Record<string, string>> =>
    (await window.electron?.acp.detect(false)) ?? {},
  queryKey: ['acp', 'detect'],
  staleTime: 30_000,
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

export const agentLimitsQuery = (agentId: string | null) =>
  queryOptions({
    queryFn:
      agentId === null
        ? skipToken
        : async () => (await window.electron?.acp.limits(agentId)) ?? {},
    queryKey: ['acp', 'limits', agentId],
    staleTime: 0,
  })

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
    orpc.account.aiProviders.add.call({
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
