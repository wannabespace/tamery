import { isMac } from '@tamery/ui/utils/os'
import { useSubscription } from 'seitu/react'

import { machine } from '~/core/runtime/machine/machine'
import type { RunsOn } from '~/core/runtime/machine/pairing'
import {
  MACHINE_QUERY_KEY,
  machinePairings,
  THIS_COMPUTER,
  useMachineRouteById,
  useMachines,
} from '~/core/runtime/machine/pairing'
import { runtime } from '~/core/runtime/runtime'

export const useLocalMachine = (runsOn: RunsOn) => {
  const route = useMachineRouteById(runsOn)
  const pairing = route?.pairing
  if (route && pairing && !pairing.teammateOf) {
    const client = machine.client(pairing)
    return {
      findDatabases: () => runtime.runPromise(client.FindLocalDatabases()),
      listSkills: () => runtime.runPromise(client.ListLocalSkills()),
      name: route.name,
      // WARN(security): Keyed by the pairing, which unpairing drops, so another pairing never sees this computer's databases or skills.
      queryKey: [MACHINE_QUERY_KEY, pairing.browserId],
    }
  }
  if (!route && window.electron) {
    const { localDatabases, localSkills } = window.electron
    return {
      findDatabases: () => localDatabases.find(),
      listSkills: () => localSkills.list(),
      name: isMac ? 'this Mac' : 'this computer',
      queryKey: ['localMachine'],
    }
  }
  return null
}

export const useLocalMachineIds = (): RunsOn[] => {
  const pairings = useSubscription(machinePairings)
  const listed = useMachines()
  return [
    ...(window.electron ? [THIS_COMPUTER] : []),
    ...listed.flatMap(({ id }) => (pairings[id] ? [id] : [])),
  ]
}
