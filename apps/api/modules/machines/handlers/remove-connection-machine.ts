import { CurrentSession } from '@tamery/api-contract/context'
import { MachinesRpcs } from '@tamery/api-contract/machines'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { ConnectionMachines } from '../connection-machines'
import { connectionMachineEvents } from '../publishers'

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
      }).pipe(Db.orDie)
  })
)
