import { BillingRpcs } from '@tamery/api-contract/billing'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { checkBillingDestinations } from '../billing-destination'
import { Subscriptions } from '../subscription'

export const upgradeSubscriptionHandler = BillingRpcs.toLayerHandler(
  'UpgradeSubscription',
  Effect.gen(function* makeUpgradeSubscription() {
    const subscriptions = yield* Subscriptions
    return (input) =>
      Effect.gen(function* upgrade() {
        const { user } = yield* CurrentSession
        yield* checkBillingDestinations(input.cancelUrl, input.successUrl)
        return yield* subscriptions.checkout(user.id, input)
      }).pipe(Db.orDie)
  })
)
