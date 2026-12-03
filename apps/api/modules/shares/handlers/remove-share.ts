import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { SharesRpcs } from '../rpcs'
import { Shares } from '../shares'

export const removeShareHandler = SharesRpcs.toLayerHandler(
  'RemoveShare',
  Effect.gen(function* makeRemoveShare() {
    const shares = yield* Shares
    return ({ id }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        Effect.asVoid(shares.remove(user.id, id))
      )
  })
)
