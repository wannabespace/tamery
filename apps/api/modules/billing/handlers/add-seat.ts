import { BillingRpcs } from '@tamery/api-contract/billing'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { Subscriptions } from '../subscription'

export const addSeatHandler = BillingRpcs.toLayerHandler(
  'AddSeat',
  Effect.gen(function* makeAddSeat() {
    const subscriptions = yield* Subscriptions
    return ({ email }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        subscriptions.seats.add(user, email)
      ).pipe(Db.orDie)
  })
)
