import { CurrentSession } from '@tamery/api-contract/context'
import { MachinesRpcs } from '@tamery/api-contract/machines'
import { Effect } from 'effect'

import { MachineLinks } from '../link'

export const pushMachineRelayHandler = MachinesRpcs.toLayerHandler(
  'PushMachineRelay',
  Effect.gen(function* makePushMachineRelay() {
    const links = yield* MachineLinks
    return ({ relayId, ...push }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        links.push(user.id, relayId, push)
      )
  })
)
