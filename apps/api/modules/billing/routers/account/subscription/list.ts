import { pick } from '@tamery/shared/utils'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { getAssignableSeats, Subscriptions } from '../../../subscription'

export const list = Effect.fn(function* list() {
  const { user } = yield* CurrentSession
  const subscriptions = yield* Effect.andThen(Subscriptions, (service) =>
    service.getAll(user.id)
  )

  return subscriptions.map((subscription) =>
    subscription.userId === user.id
      ? {
          ...pick(subscription, [
            'cancelAt',
            'cancelAtPeriodEnd',
            'id',
            'period',
            'periodEnd',
            'periodStart',
            'plan',
            'price',
            'seats',
            'status',
            'trialEnd',
            'trialStart',
          ]),
          assignableSeats: getAssignableSeats(subscription),
          isOwner: true as const,
        }
      : {
          ...pick(subscription, ['plan', 'status']),
          isOwner: false as const,
        }
  )
})
