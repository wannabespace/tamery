import { CurrentSession } from '@tamery/api-contract/context'
import { MachinesRpcs } from '@tamery/api-contract/machines'
import { Conflict } from '@tamery/shared/errors/http'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { Machines } from '../machines'
import { machineEvents, changeType } from '../publishers'

export const registerMachineHandler = MachinesRpcs.toLayerHandler(
  'RegisterMachine',
  Effect.gen(function* makeRegisterMachine() {
    const machines = yield* Machines
    const machineChanges = yield* machineEvents
    return (input) =>
      Effect.gen(function* register() {
        const { user } = yield* CurrentSession
        const row = yield* machines.register(user.id, input)
        if (!row) {
          return yield* new Conflict({
            message: 'This machine is registered to another account.',
          })
        }
        yield* machineChanges.publish(user.id, {
          type: changeType(row),
          value: row,
        })
      }).pipe(Db.orDie)
  })
)
