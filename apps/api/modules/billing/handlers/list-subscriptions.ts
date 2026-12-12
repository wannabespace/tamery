import { BillingRpcs } from '@tamery/api-contract/billing'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { Subscriptions } from '../subscription'

export const listSubscriptionsHandler = BillingRpcs.toLayerHandler(
  'ListSubscriptions',
  Effect.gen(function* makeListSubscriptions() {
    const subscriptions = yield* Subscriptions
    return () =>
      Effect.andThen(CurrentSession, ({ user }) =>
        subscriptions.list(user.id)
      ).pipe(Db.orDie)
  })
)
