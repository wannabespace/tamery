import { pick } from '@tamery/shared/utils'

import { authMiddleware, orpc } from '~/orpc'

import { getAssignableSeats, getSubscriptions } from '../../../subscription'

export const list = orpc.use(authMiddleware).handler(async ({ context }) => {
  const subscriptions = await getSubscriptions(context.user.id)

  // oxlint-disable-next-line tamery/no-comments
  // A seat shows its holder the plan and nothing of the payer's billing.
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
