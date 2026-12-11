import type { MachineId, machineNeedsSecrets } from '@tamery/shared/machine'
import { machineIdSchema, TAMERY_CLOUD } from '@tamery/shared/machine'
import { LinkKey } from '@tamery/shared/machine-link'
import { omit } from '@tamery/shared/utils'
import { eq, useLiveQuery } from '@tanstack/react-db'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { Schema } from 'effect'
import { SecureRandom } from 'effect/crypto'
import { useEffect } from 'react'
import { createStore } from 'seitu'
import { useSubscription } from 'seitu/react'
import { createWebStorageValue } from 'seitu/web'
import { z } from 'zod'

import { posthog } from '~/core/analytics/posthog'
import { queryClient } from '~/core/api/query-client'
import {
  getCollections,
  mutateOffline,
  useCollections,
} from '~/core/collections'

import type { ConnectionMachine, Machine } from './sync'

export const MACHINE_QUERY_KEY = 'machine'

const isLinkKey = Schema.is(LinkKey)

const pairingSchema = z.object({
  browserId: z.string(),
  linkKey: z.string().refine(isLinkKey).optional().catch(undefined),
  machineId: machineIdSchema,
  name: z.string(),
  secret: z.string(),
  teammateOf: z.string().optional(),
  url: z.string(),
})

export type MachinePairing = z.infer<typeof pairingSchema>

export const machinePairings = createWebStorageValue({
  defaultValue: {},
  key: 'machine-pairings',
  schema: z.record(z.string(), pairingSchema),
  type: 'localStorage',
})

/** WARN(contract): Main is its only writer, and it is never collected: its id routes a connection on it here, never over HTTP to itself. */
export const thisMachineQuery = queryOptions({
  gcTime: Infinity,
  queryFn: async () => (await window.electron?.machine.status()) ?? null,
  queryKey: ['this-machine'],
})

window.electron?.machine.onStatus((status) => {
  queryClient.setQueryData(thisMachineQuery.queryKey, status)
})

export const getThisMachineId = () =>
  queryClient.getQueryData(thisMachineQuery.queryKey)?.id ?? null

export const useThisMachineId = () =>
  useQuery({ ...thisMachineQuery, enabled: !!window.electron }).data?.id ?? null

export const machineAsks = createStore<
  Record<string, z.infer<typeof machineNeedsSecrets>['fields']>
>({})

const toRoute = ({
  asks,
  isTeammate,
  machine,
  machineId,
  pairing,
}: Omit<MachineRoute, 'name'> & { machine: Machine | null }) => ({
  asks,
  isTeammate,
  machineId,
  name:
    machine?.name ??
    pairing?.name ??
    (isTeammate ? 'a teammate’s computer' : 'another machine'),
  pairing,
})

export interface MachineRoute {
  asks: z.infer<typeof machineNeedsSecrets>['fields'] | null
  /** WARN(security): Another member's machine, from the connection's own route: this user can neither change it nor fall back. */
  isTeammate: boolean
  machineId: MachineId
  name: string
  pairing: MachinePairing | null
}

export const CLOUD = 'cloud' as const
export const THIS_COMPUTER = 'this-computer' as const

export type RunsOn = typeof CLOUD | typeof THIS_COMPUTER | MachineId

export const defaultRunsOn = (): RunsOn =>
  window.electron ? THIS_COMPUTER : CLOUD

export const isMachine = (runsOn: RunsOn): runsOn is MachineId =>
  runsOn !== CLOUD && runsOn !== THIS_COMPUTER

export const parseRunsOn = (value: string): RunsOn =>
  value === CLOUD || value === THIS_COMPUTER
    ? value
    : machineIdSchema.parse(value)

const toRunsOn = (
  row: ConnectionMachine | null,
  ownId: string | null
): RunsOn => {
  if (row?.machineId === TAMERY_CLOUD) {
    return CLOUD
  }
  return !row || row.machineId === ownId ? defaultRunsOn() : row.machineId
}

/** WARN(security): Only the owner's machines keep a per-user choice; on any other member's device the connection's route wins. */
const toTeammateMachine = (
  workspaceMachineId: string | null,
  isOwn: (machineId: string) => boolean
) =>
  workspaceMachineId && !isOwn(workspaceMachineId)
    ? machineIdSchema.parse(workspaceMachineId)
    : null

export const getTeammateMachine = (connectionId: string) => {
  const { connectionsCollection, machinesCollection } = getCollections()
  return toTeammateMachine(
    connectionsCollection.get(connectionId)?.workspaceMachineId ?? null,
    (id) => id === getThisMachineId() || machinesCollection.has(id)
  )
}

const findRow = (connectionId: string) =>
  getCollections().connectionMachinesCollection.toArray.find(
    (row) => row.connectionId === connectionId
  ) ?? null

export const getConnectionRunsOn = (connectionId: string): RunsOn =>
  getTeammateMachine(connectionId) ??
  toRunsOn(findRow(connectionId), getThisMachineId())

export const getLatestPairedMachine = () => {
  const pairings = machinePairings.get()
  const [latest] = getCollections()
    .machinesCollection.toArray.filter(({ id }) => pairings[id])
    .toSorted((a, b) => b.seenAt.getTime() - a.seenAt.getTime())
  return latest ? machineIdSchema.parse(latest.id) : null
}

export const getMachineRouteById = (
  runsOn: RunsOn,
  connectionId: string | null = null
): MachineRoute | null =>
  isMachine(runsOn)
    ? toRoute({
        asks: (connectionId && machineAsks.get()[connectionId]) || null,
        isTeammate:
          !!connectionId && getTeammateMachine(connectionId) === runsOn,
        machine: getCollections().machinesCollection.get(runsOn) ?? null,
        machineId: runsOn,
        pairing: machinePairings.get()[runsOn] ?? null,
      })
    : null

export const getMachineRoute = (connectionId: string | null) =>
  connectionId === null
    ? null
    : getMachineRouteById(getConnectionRunsOn(connectionId), connectionId)

export const useMachines = () => {
  const { machinesCollection } = useCollections()
  const { data = [] } = useLiveQuery({
    query: (q) =>
      q
        .from({ machine: machinesCollection })
        .orderBy(({ machine }) => machine.createdAt),
  })
  return data.map((machine) => ({
    ...machine,
    id: machineIdSchema.parse(machine.id),
  }))
}

export const useMachineRouteById = (
  runsOn: RunsOn,
  connectionId: string | null = null
): MachineRoute | null => {
  const machines = useMachines()
  const pairing = useSubscription(machinePairings, {
    selector: (all) => all[runsOn] ?? null,
  })
  const asks = useSubscription(machineAsks, {
    selector: (all) => (connectionId && all[connectionId]) || null,
  })
  const teammateMachine = useTeammateMachine(connectionId)
  return isMachine(runsOn)
    ? toRoute({
        asks,
        isTeammate: teammateMachine === runsOn,
        machine: machines.find((machine) => machine.id === runsOn) ?? null,
        machineId: runsOn,
        pairing,
      })
    : null
}

export const useTeammateMachine = (connectionId: string | null) => {
  const { connectionsCollection } = useCollections()
  const { data: connection } = useLiveQuery(
    (q) =>
      q
        .from({ row: connectionsCollection })
        .where(({ row }) => eq(row.id, connectionId))
        .findOne(),
    [connectionId]
  )
  const ownIds = new Set([
    useThisMachineId(),
    ...useMachines().map(({ id }) => id),
  ])
  return toTeammateMachine(connection?.workspaceMachineId ?? null, (id) =>
    ownIds.has(id)
  )
}

export const useConnectionRunsOn = (connectionId: string | null): RunsOn => {
  const { connectionMachinesCollection } = useCollections()
  const { data = [] } = useLiveQuery({
    query: (q) => q.from({ row: connectionMachinesCollection }),
  })
  const ownRunsOn = toRunsOn(
    data.find((row) => row.connectionId === connectionId) ?? null,
    useThisMachineId()
  )
  return useTeammateMachine(connectionId) ?? ownRunsOn
}

export const useMachineRoute = (connectionId: string | null) =>
  useMachineRouteById(useConnectionRunsOn(connectionId), connectionId)

export const useDropQueriesOnMachineChange = () => {
  const { connectionMachinesCollection, connectionStringsCollection } =
    useCollections()
  useEffect(() => {
    const subscription = connectionMachinesCollection.subscribeChanges(
      (changes) => {
        for (const change of changes) {
          if (change.previousValue?.machineId !== change.value.machineId) {
            connectionStringsCollection.utils.dropQueries(
              change.value.connectionId
            )
          }
        }
      }
    )
    return () => subscription.unsubscribe()
  }, [connectionMachinesCollection, connectionStringsCollection])
}

export const clearMachinePairing = (pairing: MachinePairing) => {
  machinePairings.set((all) => omit(all, [pairing.machineId]))
  queryClient.removeQueries({
    queryKey: [MACHINE_QUERY_KEY, pairing.browserId],
  })
}

/** WARN(race): Its own `mutateOffline`, after the connection's: the server checks the connection exists, and a refusal must not undo it. */
export const writeRunsOn = (connectionId: string, runsOn: RunsOn) => {
  // WARN(contract): Compare as this app reads it: a web save must not drop the desktop's `CLOUD`, nor a desktop save its own machine's row.
  if (getConnectionRunsOn(connectionId) === runsOn) {
    return
  }
  const { connectionMachinesCollection } = getCollections()
  const row = findRow(connectionId)
  const isDefault = runsOn === defaultRunsOn()
  const rowMachineId = isMachine(runsOn) ? runsOn : TAMERY_CLOUD
  const now = new Date()
  mutateOffline(() => {
    if (isDefault) {
      if (row) {
        connectionMachinesCollection.delete(row.id)
      }
    } else if (row) {
      connectionMachinesCollection.update(row.id, (draft) => {
        draft.machineId = rowMachineId
        draft.updatedAt = now
      })
    } else {
      connectionMachinesCollection.insert({
        connectionId,
        createdAt: now,
        id: SecureRandom.uuidV7Unsafe(),
        machineId: rowMachineId,
        updatedAt: now,
      })
    }
  })
  posthog.capture('connection_machine_set', {
    on_cloud: !isDefault && runsOn === CLOUD,
    on_machine: isMachine(runsOn),
  })
}
