import { CurrentSession } from '@tamery/api-contract/context'
import { MachinesRpcs } from '@tamery/api-contract/machines'
import { Effect } from 'effect'

import { Machines } from '../machines'

export const getTeammateAccessHandler = MachinesRpcs.toLayerHandler(
  'GetTeammateAccess',
  Effect.gen(function* makeGetTeammateAccess() {
    const machines = yield* Machines
    return ({ connectionId, machineId, userId }) =>
      Effect.gen(function* getTeammateAccess() {
        const { user } = yield* CurrentSession
        const role = yield* machines.getTeammateRole({
          connectionId,
          machineId,
          ownerId: user.id,
          userId,
        })
        if (role === null) {
          return null
        }
        return role === 'viewer' ? 'read' : 'write'
      })
  })
)
