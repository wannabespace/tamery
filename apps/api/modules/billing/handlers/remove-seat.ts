import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { BillingRpcs } from '../rpcs'
import { Subscriptions } from '../subscription'

export const removeSeatHandler = BillingRpcs.toLayerHandler(
  'RemoveSeat',
  Effect.gen(function* makeRemoveSeat() {
    const subscriptions = yield* Subscriptions
    return ({ id }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        subscriptions.seats.remove(user.id, id)
      )
  })
)
