import { Alert02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { ListSubscriptions } from '@tamery/api-contract/billing/list-subscriptions'
import { PRO_TRIAL_DAYS } from '@tamery/shared/billing/credits'
import type { SubscriptionPlan } from '@tamery/shared/billing/permissions'
import type { PricingPlan } from '@tamery/shared/billing/plans'
import {
  getPriceUnit,
  HOBBY_PLAN,
  PAID_PLANS,
} from '@tamery/shared/billing/plans'
import { SUBSCRIPTION_PAST_DUE_MESSAGE } from '@tamery/shared/constants'
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@tamery/ui/components/alert'
import { Badge } from '@tamery/ui/components/badge'
import { Button } from '@tamery/ui/components/button'
import { LoadingContent } from '@tamery/ui/components/custom/loading-content'
import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { Tabs, TabsList, TabsTrigger } from '@tamery/ui/components/tabs'
import { useMutation, useQuery } from '@tanstack/react-query'
import { format, formatDistanceToNow } from 'date-fns'
import type { Rpc } from 'effect/rpc'
import { useState } from 'react'

import {
  subscriptionsQueryOptions,
  useSubscription,
} from '~/core/user/use-subscription'
import { posthog } from '~/lib/posthog'
import { rpc } from '~/lib/rpc'

import { openStripe, stripeReturnUrl } from './stripe'
import { TeamSeats } from './team-seats'

type Subscription = Rpc.Success<typeof ListSubscriptions>[number]
type OwnSubscription = Extract<Subscription, { isOwner: true }>

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-US', {
    currency: 'USD',
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: 2,
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    style: 'currency',
  }).format(amount)

const getStatus = (subscription: OwnSubscription, trialEndsLater: boolean) => {
  if (subscription.cancelAt) {
    return `Cancels on ${format(subscription.cancelAt, 'MMM d, yyyy')}`
  }
  if (subscription.cancelAtPeriodEnd) {
    return 'Cancels at the end of this period'
  }
  if (
    subscription.status === 'trialing' &&
    trialEndsLater &&
    subscription.trialEnd
  ) {
    return `Free trial ends ${formatDistanceToNow(subscription.trialEnd, { addSuffix: true })}`
  }
  if (subscription.periodEnd) {
    return `Next payment on ${format(subscription.periodEnd, 'MMM d, yyyy')}`
  }
  return 'No upcoming payment'
}

const getPlanDescription = (
  plan: PricingPlan,
  subscription: Subscription | null,
  offersTrial: boolean
) => {
  if (offersTrial) {
    return `${plan.description}. Starts with a ${PRO_TRIAL_DAYS}-day free trial.`
  }
  if (subscription?.plan === plan.id && !subscription.isOwner) {
    return 'Your team pays for your seat.'
  }
  return plan.description
}

export const Plan = () => {
  const { subscription } = useSubscription()
  const ownSubscription = subscription?.isOwner ? subscription : null
  const { data: subscriptions } = useQuery(subscriptionsQueryOptions)
  const [isYearly, setIsYearly] = useState(false)
  const upgrade = useMutation({
    mutationFn: (plan: SubscriptionPlan) =>
      rpc.UpgradeSubscription.call({
        cancelUrl: stripeReturnUrl('account'),
        isYearly,
        plan,
        successUrl: stripeReturnUrl('account'),
      }),
    mutationKey: rpc.UpgradeSubscription.key(),
    onSettled: (_data, error, plan) => {
      posthog.capture('subscription_checkout_started', {
        plan,
        success: !error,
      })
    },
    onSuccess: openStripe,
  })
  const portal = useMutation({
    mutationFn: (intent: 'change_seats' | 'manage' | 'switch_to_team') =>
      rpc.OpenBillingPortal.call({
        changePlan: intent !== 'manage',
        returnUrl: stripeReturnUrl('account'),
      }),
    mutationKey: rpc.OpenBillingPortal.key(),
    onSettled: (_data, error, intent) => {
      posthog.capture('billing_portal_opened', { intent, success: !error })
    },
    onSuccess: openStripe,
  })
  const openingIntent = (portal.isPending && portal.variables) || null
  // oxlint-disable-next-line react/hook-use-state -- frozen at mount, never set
  const [mountedAt] = useState(() => Date.now())
  const trialEndsLater = Boolean(
    ownSubscription?.trialEnd && ownSubscription.trialEnd.getTime() > mountedAt
  )
  const shownPeriod =
    ownSubscription?.period ?? (isYearly ? 'yearly' : 'monthly')
  const offersTrial =
    !subscription && subscriptions?.some((s) => s.isOwner) === false

  return (
    <>
      {ownSubscription?.status === 'past_due' && (
        <Alert variant="destructive">
          <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
          <AlertTitle>Payment issue with your subscription</AlertTitle>
          <AlertDescription>{SUBSCRIPTION_PAST_DUE_MESSAGE}</AlertDescription>
        </Alert>
      )}
      <SettingsGroup title="Plan">
        <SettingsRow
          title={HOBBY_PLAN.name}
          description={HOBBY_PLAN.description}
        >
          {!subscription && <Badge variant="secondary">Current</Badge>}
        </SettingsRow>
        {PAID_PLANS.map((plan) => {
          const isCurrent = subscription?.plan === plan.id

          return (
            <SettingsRow
              key={plan.id}
              title={
                <span className="flex items-baseline gap-2">
                  {plan.name}
                  <span className="text-muted-foreground text-xs font-normal">
                    {`${formatCurrency(isCurrent && ownSubscription ? ownSubscription.price : plan.price[shownPeriod])} ${getPriceUnit(plan, shownPeriod)}`}
                  </span>
                </span>
              }
              description={getPlanDescription(plan, subscription, offersTrial)}
            >
              {isCurrent && <Badge variant="secondary">Current</Badge>}
              {!subscription && (
                <Button
                  size="sm"
                  variant={plan.highlighted ? 'default' : 'outline'}
                  disabled={upgrade.isPending}
                  onClick={() => upgrade.mutate(plan.id)}
                >
                  <LoadingContent
                    loading={upgrade.isPending && upgrade.variables === plan.id}
                  >
                    Upgrade
                  </LoadingContent>
                </Button>
              )}
              {plan.perSeat && ownSubscription?.plan === 'pro' && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={portal.isPending}
                  onClick={() => portal.mutate('switch_to_team')}
                >
                  <LoadingContent loading={openingIntent === 'switch_to_team'}>
                    Switch to Team
                  </LoadingContent>
                </Button>
              )}
            </SettingsRow>
          )
        })}
        {!subscription && (
          <SettingsRow
            title="Billing period"
            description="Yearly gives you 2 months free."
          >
            <Tabs
              value={isYearly ? 'yearly' : 'monthly'}
              onValueChange={(value) => setIsYearly(value === 'yearly')}
            >
              <TabsList>
                <TabsTrigger value="monthly">Monthly</TabsTrigger>
                <TabsTrigger value="yearly">Yearly</TabsTrigger>
              </TabsList>
            </Tabs>
          </SettingsRow>
        )}
      </SettingsGroup>
      {ownSubscription?.plan === 'team' && (
        <TeamSeats
          assignableSeats={ownSubscription.assignableSeats}
          isTrial={ownSubscription.status === 'trialing'}
          seats={ownSubscription.seats}
          isChangingSeats={openingIntent === 'change_seats'}
          isOpeningPortal={portal.isPending}
          onChangeSeats={() => portal.mutate('change_seats')}
        />
      )}
      {ownSubscription && (
        <SettingsGroup title="Billing">
          <SettingsRow
            title={getStatus(ownSubscription, trialEndsLater)}
            description="Change your plan or payment method, or cancel, in the billing portal."
          >
            <Button
              variant="outline"
              size="sm"
              disabled={portal.isPending}
              onClick={() => portal.mutate('manage')}
            >
              <LoadingContent loading={openingIntent === 'manage'}>
                Manage
              </LoadingContent>
            </Button>
          </SettingsRow>
        </SettingsGroup>
      )}
    </>
  )
}
