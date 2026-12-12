import { CurrentSession } from '@tamery/api-contract/context'
import { MachinesRpcs } from '@tamery/api-contract/machines'
import { Effect, Stream } from 'effect'

import { Db } from '~/platform/db'

import { MachineLinks } from '../link'

export const relayMachineHandler = MachinesRpcs.toLayerHandler(
  'RelayMachine',
  Effect.gen(function* makeRelayMachine() {
    const links = yield* MachineLinks
    return ({ machineId, request }) =>
      Stream.unwrap(
        Effect.gen(function* relayMachine() {
          const { user } = yield* CurrentSession
          return links.relay(user.id, machineId, request)
        })
      ).pipe(Db.orDieStream)
  })
)
