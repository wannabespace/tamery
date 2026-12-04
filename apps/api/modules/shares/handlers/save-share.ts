import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { SharesRpcs } from '../rpcs'
import { Shares } from '../shares'

export const saveShareHandler = SharesRpcs.toLayerHandler(
  'SaveShare',
  Effect.gen(function* makeSaveShare() {
    const shares = yield* Shares
    return (input) =>
      Effect.andThen(CurrentSession, ({ user }) => shares.save(user.id, input))
  })
)
