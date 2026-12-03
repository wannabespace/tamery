import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { BillingRpcs } from '../rpcs'
import { Subscriptions } from '../subscription'

export const listSeatsHandler = BillingRpcs.toLayerHandler(
  'ListSeats',
  Effect.gen(function* makeListSeats() {
    const subscriptions = yield* Subscriptions
    return () =>
      Effect.andThen(CurrentSession, ({ user }) =>
        subscriptions.seats.list(user.id)
      )
  })
)
