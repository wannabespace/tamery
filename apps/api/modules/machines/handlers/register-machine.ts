import { Conflict } from '@tamery/shared/errors/http'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Machines } from '../machines'
import { machineEvents, changeType } from '../publishers'
import { MachinesRpcs } from '../rpcs'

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
      })
  })
)
