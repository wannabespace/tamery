import { useLiveQuery } from '@tanstack/react-db'
import { useSubscription } from 'seitu/react'

import { getCollections } from '~/core/collections'
import { machinePairings } from '~/core/machine/pairings'
import { ListSection } from '~/ui/list-section'

import { MachineRow } from './machine-row'

export const MachinesSection = () => {
  const { machinesCollection } = getCollections()
  const { data: machines = [] } = useLiveQuery({
    query: (q) =>
      q
        .from({ machine: machinesCollection })
        .orderBy(({ machine }) => machine.createdAt),
  })
  const pairings = useSubscription(machinePairings)

  if (machines.length === 0) {
    return null
  }
  return (
    <ListSection
      footer="Connect a computer that runs Tamery to open the connections that run there. Queries reach it through Tamery, sealed so only that computer reads them."
      title="Machines"
    >
      {machines.map((row, index) => (
        <MachineRow
          key={row.id}
          pairing={pairings[row.id] ?? null}
          row={row}
          separated={index < machines.length - 1}
        />
      ))}
    </ListSection>
  )
}
