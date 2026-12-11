import { TAMERY_CLOUD } from '@tamery/shared/machine'
import { useLiveQuery } from '@tanstack/react-db'
import { useEffect, useState } from 'react'
import { useSubscription } from 'seitu/react'

import { getCollections } from '../collections'
import { runsOnSynced } from '../storage/preferences'
import type { MachinePairing } from './pairings'
import { machinePairings } from './pairings'
import type { ConnectionMachine, Machine } from './sync'

export interface RunsOnMachine {
  kind: 'machine'
  machineId: string
  name: string
  pairing: MachinePairing | null
}

export type RunsOn = RunsOnMachine | { kind: 'phone' } | { kind: 'unknown' }

const toRunsOn = (
  known: boolean,
  row: ConnectionMachine | undefined,
  machines: readonly Machine[],
  pairings: Record<string, MachinePairing>
): RunsOn => {
  if (!known) {
    return { kind: 'unknown' }
  }
  if (!row || row.machineId === TAMERY_CLOUD) {
    return { kind: 'phone' }
  }
  return {
    kind: 'machine',
    machineId: row.machineId,
    name:
      machines.find((machine) => machine.id === row.machineId)?.name ??
      pairings[row.machineId]?.name ??
      'another machine',
    pairing: pairings[row.machineId] ?? null,
  }
}

export const getRouteKey = (runsOn: RunsOn) =>
  runsOn.kind === 'machine'
    ? (runsOn.pairing?.browserId ?? runsOn.machineId)
    : runsOn.kind

/** WARN(security): A connection runs where its user chose: never on this iPhone or the cloud proxy while Runs on names a machine or is not known yet. */
export const getRunsOn = (connectionId: string) => {
  const { connectionMachinesCollection: routes, machinesCollection } =
    getCollections()
  return toRunsOn(
    routes.isReady() && routes.utils.isSynced() && runsOnSynced.get(),
    routes.toArray.find((row) => row.connectionId === connectionId),
    machinesCollection.toArray,
    machinePairings.get()
  )
}

export const useRunsOn = () => {
  const { connectionMachinesCollection: routes, machinesCollection } =
    getCollections()
  const { data: rows = [], isReady } = useLiveQuery({
    query: (q) => q.from({ row: routes }),
  })
  const { data: machines = [] } = useLiveQuery({
    query: (q) => q.from({ machine: machinesCollection }),
  })
  const [syncedRoutes, setSyncedRoutes] = useState(() =>
    routes.utils.isSynced() ? routes : null
  )
  useEffect(() => {
    void routes.utils.whenSynced().then(() => setSyncedRoutes(routes))
  }, [routes])
  const caughtUp = useSubscription(runsOnSynced)
  const pairings = useSubscription(machinePairings)
  return (connectionId: string) =>
    toRunsOn(
      isReady && syncedRoutes === routes && caughtUp,
      rows.find((row) => row.connectionId === connectionId),
      machines,
      pairings
    )
}
