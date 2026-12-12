import { BillingRpcs } from '@tamery/api-contract/billing'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { Subscriptions } from '../subscription'

export const listSeatsHandler = BillingRpcs.toLayerHandler(
  'ListSeats',
  Effect.gen(function* makeListSeats() {
    const subscriptions = yield* Subscriptions
    return () =>
      Effect.andThen(CurrentSession, ({ user }) =>
        subscriptions.seats.list(user.id)
      ).pipe(Db.orDie)
  })
)
