import { CurrentSession } from '@tamery/api-contract/context'
import { MachinesRpcs } from '@tamery/api-contract/machines'
import { machineIdSchema } from '@tamery/shared/machine'
import { Effect } from 'effect'

import { Connections } from '~/modules/connections'
import { Db } from '~/platform/db'

import { Machines } from '../machines'
import { machineEvents } from '../publishers'

export const removeMachineHandler = MachinesRpcs.toLayerHandler(
  'RemoveMachine',
  Effect.gen(function* makeRemoveMachine() {
    const connections = yield* Connections
    const machines = yield* Machines
    const machineChanges = yield* machineEvents
    return ({ id }) =>
      Effect.gen(function* remove() {
        const { user } = yield* CurrentSession
        if (yield* machines.canRunOn(user.id, machineIdSchema.parse(id))) {
          yield* connections.clearWorkspaceMachine(id)
        }
        yield* machines.remove(user.id, id)
        yield* machineChanges.publish(user.id, { key: id, type: 'delete' })
      }).pipe(Db.orDie)
  })
)
