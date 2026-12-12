import { CurrentSession } from '@tamery/api-contract/context'
import { MachinesRpcs } from '@tamery/api-contract/machines'
import { Effect, Stream } from 'effect'

import { Db } from '~/platform/db'

import { MachineLinks } from '../link'

export const linkMachineHandler = MachinesRpcs.toLayerHandler(
  'LinkMachine',
  Effect.gen(function* makeLinkMachine() {
    const links = yield* MachineLinks
    return (input) =>
      Stream.unwrap(
        Effect.gen(function* linkMachine() {
          const { user } = yield* CurrentSession
          return links.link(user.id, input)
        })
      ).pipe(Db.orDieStream)
  })
)
