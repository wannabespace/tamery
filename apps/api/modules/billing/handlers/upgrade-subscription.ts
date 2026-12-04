import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { checkBillingDestinations } from '../billing-destination'
import { BillingRpcs } from '../rpcs'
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
      })
  })
)
