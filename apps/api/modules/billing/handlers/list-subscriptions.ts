import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { BillingRpcs } from '../rpcs'
import { Subscriptions } from '../subscription'

export const listSubscriptionsHandler = BillingRpcs.toLayerHandler(
  'ListSubscriptions',
  Effect.gen(function* makeListSubscriptions() {
    const subscriptions = yield* Subscriptions
    return () =>
      Effect.andThen(CurrentSession, ({ user }) => subscriptions.list(user.id))
  })
)
