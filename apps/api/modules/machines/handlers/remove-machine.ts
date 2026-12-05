import { CurrentSession } from '@tamery/api-contract/context'
import { MachinesRpcs } from '@tamery/api-contract/machines'
import { Effect } from 'effect'

import { Machines } from '../machines'
import { machineEvents } from '../publishers'

export const removeMachineHandler = MachinesRpcs.toLayerHandler(
  'RemoveMachine',
  Effect.gen(function* makeRemoveMachine() {
    const machines = yield* Machines
    const machineChanges = yield* machineEvents
    return ({ id }) =>
      Effect.gen(function* remove() {
        const { user } = yield* CurrentSession
        yield* machines.remove(user.id, id)
        yield* machineChanges.publish(user.id, { key: id, type: 'delete' })
      })
  })
)
