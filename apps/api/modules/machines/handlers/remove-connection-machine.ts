import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { ConnectionMachines } from '../connection-machines'
import { connectionMachineEvents } from '../publishers'
import { MachinesRpcs } from '../rpcs'

export const removeConnectionMachineHandler = MachinesRpcs.toLayerHandler(
  'RemoveConnectionMachine',
  Effect.gen(function* makeRemoveConnectionMachine() {
    const connectionMachines = yield* ConnectionMachines
    const connectionMachineChanges = yield* connectionMachineEvents
    return ({ id }) =>
      Effect.gen(function* remove() {
        const { user } = yield* CurrentSession
        yield* connectionMachines.remove(user.id, id)
        yield* connectionMachineChanges.publish(user.id, {
          key: id,
          type: 'delete',
        })
      })
  })
)
