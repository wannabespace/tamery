import { BillingRpcs } from '@tamery/api-contract/billing'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { Subscriptions } from '../subscription'

export const removeSeatHandler = BillingRpcs.toLayerHandler(
  'RemoveSeat',
  Effect.gen(function* makeRemoveSeat() {
    const subscriptions = yield* Subscriptions
    return ({ id }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        subscriptions.seats.remove(user.id, id)
      ).pipe(Db.orDie)
  })
)
