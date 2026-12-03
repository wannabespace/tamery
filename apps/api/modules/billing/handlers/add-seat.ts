import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { BillingRpcs } from '../rpcs'
import { Subscriptions } from '../subscription'

export const addSeatHandler = BillingRpcs.toLayerHandler(
  'AddSeat',
  Effect.gen(function* makeAddSeat() {
    const subscriptions = yield* Subscriptions
    return ({ email }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        subscriptions.seats.add(user, email)
      )
  })
)
