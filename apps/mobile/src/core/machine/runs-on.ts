import { TAMERY_CLOUD } from '@tamery/shared/machine'
import { useLiveQuery } from '@tanstack/react-db'
import { useSubscription } from 'seitu/react'

import { getCollections } from '../collections'
import type { MachinePairing } from './pairings'
import { machinePairings } from './pairings'
import type { ConnectionMachine, Machine } from './sync'

export interface RunsOnMachine {
  machineId: string
  name: string
  pairing: MachinePairing | null
}

const toRunsOn = (
  row: ConnectionMachine | undefined,
  machines: readonly Machine[],
  pairings: Record<string, MachinePairing>
): RunsOnMachine | null =>
  row && row.machineId !== TAMERY_CLOUD
    ? {
        machineId: row.machineId,
        name:
          machines.find((machine) => machine.id === row.machineId)?.name ??
          pairings[row.machineId]?.name ??
          'another machine',
        pairing: pairings[row.machineId] ?? null,
      }
    : null

/** WARN(security): A connection runs where its user chose: never on this iPhone or the cloud proxy when its Runs on names a machine. */
export const getRunsOnMachine = (connectionId: string) => {
  const { connectionMachinesCollection, machinesCollection } = getCollections()
  return toRunsOn(
    connectionMachinesCollection.toArray.find(
      (row) => row.connectionId === connectionId
    ),
    machinesCollection.toArray,
    machinePairings.get()
  )
}

export const useRunsOnMachines = () => {
  const { connectionMachinesCollection, machinesCollection } = getCollections()
  const { data: rows = [] } = useLiveQuery({
    query: (q) => q.from({ row: connectionMachinesCollection }),
  })
  const { data: machines = [] } = useLiveQuery({
    query: (q) => q.from({ machine: machinesCollection }),
  })
  const pairings = useSubscription(machinePairings)
  return (connectionId: string) =>
    toRunsOn(
      rows.find((row) => row.connectionId === connectionId),
      machines,
      pairings
    )
}
