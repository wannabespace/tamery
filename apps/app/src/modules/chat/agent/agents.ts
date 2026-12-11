import type { AgentFamily } from '@tamery/shared/ai/provider'
import { queryOptions, skipToken, useQuery } from '@tanstack/react-query'
import { Effect, Option, Schema } from 'effect'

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

const ONLINE_POLL_MS = 30_000

export const onlineAgentsQuery = {
  ...rpc.ListOnlineAgents.queryOptions(),
  refetchInterval: ONLINE_POLL_MS,
}

export const useReachableAgentIds = (
  aiProviders: readonly { enabled: boolean; kind: string }[]
) => {
  const needsAgents = aiProviders.some(
    ({ enabled, kind }) => enabled && kind === 'agent'
  )
  const { data, isError } = useQuery({
    ...agentsQuery,
    enabled: !!window.electron && needsAgents,
  })
  const { data: online = [] } = useQuery({
    ...onlineAgentsQuery,
    enabled: needsAgents,
  })
  if (!needsAgents) {
    return []
  }
  if (!window.electron) {
    return online
  }
  const local = data?.map(({ id }) => id) ?? (isError ? [] : undefined)
  return local && [...local, ...online]
}

const LEGACY_LABELS: Record<string, string> = {
  five_hour: '5-hour limit',
  seven_day: 'Weekly limit',
  seven_day_opus: 'Weekly Opus limit',
  seven_day_sonnet: 'Weekly Sonnet limit',
}

const decodeLegacyLimits = Schema.decodeUnknownOption(
  Schema.Record(
    Schema.String,
    Schema.Struct({ resetsAt: Schema.Finite, utilization: Schema.Finite })
  )
)

// WARN(deprecated): Desktop 0.99.x answers `limits` as a record by window, in seconds and fractions, and has no `refreshLimits`.
const readLimits = (limits: unknown): AgentLimit[] =>
  Array.isArray(limits)
    ? limits
    : Object.entries(
        Option.getOrElse(decodeLegacyLimits(limits), () => ({}))
      ).map(([key, { resetsAt, utilization }]) => ({
        label: LEGACY_LABELS[key] ?? key,
        resetsAt: resetsAt * 1000,
        used: Math.min(Math.max(utilization * 100, 0), 100),
      }))

const LIMITS_STALE_MS = 5 * 60_000

// WARN(contract): `refreshLimits` starts the agent to ask it, so only Settings → AI does, at most every few minutes; both fill one entry, the stored limits first.
export const agentLimitsQuery = (
  agentId: string | null,
  read: 'limits' | 'refreshLimits' = 'limits'
) => {
  const queryKey = ['acp', 'limits', agentId]
  return queryOptions({
    queryFn:
      agentId === null
        ? skipToken
        : ({ client }) =>
            Effect.runPromise(
              Effect.gen(function* readAgentLimits() {
                const acp = window.electron?.acp
                if (!acp) {
                  return []
                }
                const stored = readLimits(
                  yield* Effect.promise(() => acp.limits(agentId))
                )
                if (read === 'limits' || !('refreshLimits' in acp)) {
                  return stored
                }
                if (stored.length > 0) {
                  client.setQueryData(queryKey, stored)
                }
                return readLimits(
                  yield* Effect.promise(() => acp.refreshLimits(agentId))
                )
              })
            ),
    queryKey,
    refetchOnMount: read === 'limits' ? 'always' : true,
    staleTime: read === 'limits' ? 0 : LIMITS_STALE_MS,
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
