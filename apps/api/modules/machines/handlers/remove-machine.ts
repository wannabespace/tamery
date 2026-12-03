import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Machines } from '../machines'
import { machineEvents } from '../publishers'
import { MachinesRpcs } from '../rpcs'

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
