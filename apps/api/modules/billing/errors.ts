import { aiBudgetErrors } from '@tamery/shared/credits'
import type { MeteredFeature } from '@tamery/shared/usage'
import { Schema } from 'effect'

import type { ORPCErrorTable } from '~/platform/orpc-error'

export const PAID_CALLS_BUSY_MESSAGE =
  'Tamery AI is already answering several of your requests. Try again once one of them finishes.'

const LIMIT_REACHED_MESSAGES = {
  complete:
    'Weekly AI autocomplete limit reached. Upgrade to Pro for unlimited suggestions.',
  filters:
    'You have reached the free AI usage limit. Please subscribe to a Pro plan to continue using AI features.',
} as const satisfies Partial<Record<MeteredFeature, string>>

export class AiBudgetSpent extends Schema.TaggedError<AiBudgetSpent>()(
  'AiBudgetSpent',
  {}
) {}

export class PaidCallsBusy extends Schema.TaggedError<PaidCallsBusy>()(
  'PaidCallsBusy',
  {}
) {}

export class WeeklyLimitReached extends Schema.TaggedError<WeeklyLimitReached>()(
  'WeeklyLimitReached',
  { feature: Schema.Literals(['complete', 'filters'] as const) }
) {}

export class StripeNotConfigured extends Schema.TaggedError<StripeNotConfigured>()(
  'StripeNotConfigured',
  {}
) {}

export class LockTimedOut extends Schema.TaggedError<LockTimedOut>()(
  'LockTimedOut',
  { cause: Schema.Unknown }
) {}

export const billingErrors = {
  AiBudgetSpent: () => ({
    code: 'AI_BUDGET_SPENT',
    message: aiBudgetErrors.AI_BUDGET_SPENT.message,
  }),
  PaidCallsBusy: () => ({
    code: 'TOO_MANY_REQUESTS',
    message: PAID_CALLS_BUSY_MESSAGE,
  }),
  StripeNotConfigured: () => ({
    code: 'INTERNAL_SERVER_ERROR',
    message: 'Stripe is not configured',
  }),
  WeeklyLimitReached: ({ feature }: WeeklyLimitReached) => ({
    code: 'TOO_MANY_REQUESTS',
    message: LIMIT_REACHED_MESSAGES[feature],
  }),
} satisfies ORPCErrorTable
