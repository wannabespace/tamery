import type { AgentFamily } from '@tamery/shared/ai/provider'
import {
  queryOptions,
  skipToken,
  useQueries,
  useQuery,
} from '@tanstack/react-query'
import { Effect, Option, Schema } from 'effect'
import { useSubscription } from 'seitu/react'

import { queryClient } from '~/core/api/query-client'
import { rpc } from '~/core/api/rpc'
import { machine } from '~/core/runtime/machine/machine'
import type { MachinePairing } from '~/core/runtime/machine/pairing'
import {
  getThisMachineId,
  MACHINE_QUERY_KEY,
  machinePairings,
  useThisMachineId,
} from '~/core/runtime/machine/pairing'
import { runtime } from '~/core/runtime/runtime'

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

export type AgentPlace =
  | { kind: 'here' }
  | { kind: 'machine'; pairing: MachinePairing }

/** WARN(contract): Where to reach an agent: this desktop app, or a computer this browser paired with that lets other devices use its agents. */
export type AgentPlaces = ReadonlyMap<string, AgentPlace>

const HERE: AgentPlace = { kind: 'here' }

export const AGENT_REACH_HINT =
  'Open Tamery on the computer you added it on, with Settings → Machines → This computer and Settings → AI → Your other devices on there, then connect to that computer here in Settings → Machines and allow its agents.'
const MACHINE_AGENTS_POLL_MS = 30_000

/** WARN(security): Asks only a paired machine, so no synced row makes this browser contact one it never connected. */
export const machineAgentsQuery = (pairing: MachinePairing) =>
  queryOptions({
    queryFn: () =>
      runtime.runPromise(machine.client(pairing).ListMachineAgents()),
    queryKey: [MACHINE_QUERY_KEY, pairing.browserId, 'agents'],
    refetchInterval: MACHINE_AGENTS_POLL_MS,
    retry: false,
    // WARN(contract): A computer asleep, offline or on an older Tamery fails this, which only leaves its agents out.
    throwOnError: false,
  })

/** WARN(security): A machine runs agents only over the link, sealed; one reached at its address lists none. */
const otherPairings = (
  pairings: Record<string, MachinePairing>,
  thisMachineId: string | null
) =>
  Object.values(pairings).filter(
    ({ linkKey, machineId }) => machineId !== thisMachineId && !!linkKey
  )

const toPlaces = (
  local: readonly { id: string }[],
  remote: readonly (readonly [MachinePairing, readonly string[] | null])[]
): AgentPlaces =>
  new Map<string, AgentPlace>([
    ...remote.flatMap(([pairing, agentIds]) =>
      (agentIds ?? []).map(
        (agentId) =>
          [agentId, { kind: 'machine', pairing } satisfies AgentPlace] as const
      )
    ),
    ...local.map(({ id }) => [id, HERE] as const),
  ])

export const findAgentPlaces = Effect.gen(function* findAgentPlaces() {
  const local = window.electron
    ? yield* Effect.promise(() =>
        queryClient.query({ ...agentsQuery, staleTime: 'static' })
      )
    : []
  const remote = yield* Effect.forEach(
    otherPairings(machinePairings.get(), getThisMachineId()),
    (pairing) =>
      Effect.promise(() =>
        queryClient
          .query({
            ...machineAgentsQuery(pairing),
            staleTime: MACHINE_AGENTS_POLL_MS,
          })
          .catch(() => null)
      ).pipe(Effect.map((agentIds) => [pairing, agentIds] as const)),
    { concurrency: 'unbounded' }
  )
  return toPlaces(local, remote)
})

export const hasAgentProvider = (
  aiProviders: readonly { enabled: boolean; kind: string }[]
) => aiProviders.some(({ enabled, kind }) => enabled && kind === 'agent')

/** WARN(contract): Undefined while any computer has not answered yet, so a check in flight never reads as offline. */
export const useAgentPlaces = (
  aiProviders: readonly { enabled: boolean; kind: string }[]
): AgentPlaces | undefined => {
  const needsAgents = hasAgentProvider(aiProviders)
  const local = useQuery({
    ...agentsQuery,
    enabled: !!window.electron && needsAgents,
  })
  const pairings = otherPairings(
    useSubscription(machinePairings),
    useThisMachineId()
  )
  const remote = useQueries({
    queries: pairings.map((pairing) => ({
      ...machineAgentsQuery(pairing),
      enabled: needsAgents,
    })),
  })
  if (!needsAgents) {
    return new Map()
  }
  if (
    (window.electron && local.isPending) ||
    remote.some(({ isPending }) => isPending)
  ) {
    return undefined
  }
  return toPlaces(
    local.data ?? [],
    pairings.map((pairing, index) => [pairing, remote[index]?.data ?? null])
  )
}

export const useReachableAgentIds = (
  aiProviders: readonly { enabled: boolean; kind: string }[]
) => {
  const places = useAgentPlaces(aiProviders)
  return places && [...places.keys()]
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
