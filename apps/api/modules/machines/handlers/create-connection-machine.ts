import { CurrentSession } from '@tamery/api-contract/context'
import { MachinesRpcs } from '@tamery/api-contract/machines'
import { NotFound } from '@tamery/shared/errors/http'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { ConnectionMachines } from '../connection-machines'
import { toMachineId } from '../machine-id'
import { connectionMachineEvents, changeType } from '../publishers'

export const createConnectionMachineHandler = MachinesRpcs.toLayerHandler(
  'CreateConnectionMachine',
  Effect.gen(function* makeCreateConnectionMachine() {
    const connectionMachines = yield* ConnectionMachines
    const connectionMachineChanges = yield* connectionMachineEvents
    return (input) =>
      Effect.gen(function* create() {
        const { user } = yield* CurrentSession
        const row = yield* connectionMachines.create(user.id, {
          ...input,
          machineId: toMachineId(input.machineId),
        })
        if (!row) {
          return yield* new NotFound({
            message: 'Connection or machine not found',
          })
        }
        yield* connectionMachineChanges.publish(user.id, {
          type: changeType(row),
          value: row,
        })
        return row
      }).pipe(Db.orDie)
  })
)
