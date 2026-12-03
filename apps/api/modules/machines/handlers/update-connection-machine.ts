import { NotFound } from '@tamery/shared/errors/http'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { ConnectionMachines } from '../connection-machines'
import { toMachineId } from '../machine-id'
import { connectionMachineEvents } from '../publishers'
import { MachinesRpcs } from '../rpcs'

export const updateConnectionMachineHandler = MachinesRpcs.toLayerHandler(
  'UpdateConnectionMachine',
  Effect.gen(function* makeUpdateConnectionMachine() {
    const connectionMachines = yield* ConnectionMachines
    const connectionMachineChanges = yield* connectionMachineEvents
    return ({ id, machineId }) =>
      Effect.gen(function* update() {
        const { user } = yield* CurrentSession
        const updated = yield* connectionMachines.update(user.id, {
          id,
          machineId: toMachineId(machineId),
        })
        if (!updated) {
          return yield* new NotFound({ message: 'Machine not found' })
        }
        yield* connectionMachineChanges.publish(user.id, {
          type: 'update',
          value: updated,
        })
        return updated
      })
  })
)
