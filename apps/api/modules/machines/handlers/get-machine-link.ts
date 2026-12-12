import { CurrentSession } from '@tamery/api-contract/context'
import { MachinesRpcs } from '@tamery/api-contract/machines'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { MachineLinks } from '../link'

export const getMachineLinkHandler = MachinesRpcs.toLayerHandler(
  'GetMachineLink',
  Effect.gen(function* makeGetMachineLink() {
    const links = yield* MachineLinks
    return ({ machineId }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        links.key(user.id, machineId)
      ).pipe(Db.orDie)
  })
)
