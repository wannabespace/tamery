import { pick } from '@tamery/shared/utils'
import { Effect } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { getAssignableSeats, Subscriptions } from '../../../subscription'

export const list = orpc.use(authMiddleware).effect(function* listHandler({
  context,
}) {
  const subscriptions = yield* Effect.andThen(Subscriptions, (service) =>
    service.getAll(context.user.id)
  )

  return subscriptions.map((subscription) =>
    subscription.userId === context.user.id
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
