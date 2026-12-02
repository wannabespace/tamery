import { Schema } from 'effect'

import type { MeteredFeature } from '../usage'
import { withMessage } from './http'

const LIMIT_REACHED_MESSAGES = {
  complete:
    'Weekly AI autocomplete limit reached. Upgrade to Pro for unlimited suggestions.',
  filters:
    'You have reached the free AI usage limit. Please subscribe to a Pro plan to continue using AI features.',
} as const satisfies Partial<Record<MeteredFeature, string>>

export type WeeklyLimitedFeature = keyof typeof LIMIT_REACHED_MESSAGES

export class AiBudgetSpent extends Schema.TaggedError<AiBudgetSpent>()(
  'AiBudgetSpent',
  withMessage(
    "You've used this month's included AI budget and your credits. Add credits or turn on auto top-up to keep going."
  )
) {
  static readonly status = 429
}

export class AutoTopUpNeedsCard extends Schema.TaggedError<AutoTopUpNeedsCard>()(
  'AutoTopUpNeedsCard',
  withMessage(
    'Auto top-up charges the card of your last top-up: add credits once first.'
  )
) {
  static readonly status = 412
}

export class CheckoutTimedOut extends Schema.TaggedError<CheckoutTimedOut>()(
  'CheckoutTimedOut',
  withMessage('Checkout took too long to open. Try again in a moment.')
) {
  static readonly status = 504
}

export class NoAiProvider extends Schema.TaggedError<NoAiProvider>()(
  'NoAiProvider',
  withMessage('None of your AI providers can answer here.')
) {
  static readonly status = 403
}

export class PaidCallsBusy extends Schema.TaggedError<PaidCallsBusy>()(
  'PaidCallsBusy',
  withMessage(
    'Tamery AI is already answering several of your requests. Try again once one of them finishes.'
  )
) {
  static readonly status = 429
}

export class StripeNotConfigured extends Schema.TaggedError<StripeNotConfigured>()(
  'StripeNotConfigured',
  withMessage('Stripe is not configured')
) {
  static readonly status = 500
}

export class WeeklyLimitReached extends Schema.TaggedError<WeeklyLimitReached>()(
  'WeeklyLimitReached',
  { message: Schema.String }
) {
  static readonly status = 429

  static of(feature: WeeklyLimitedFeature) {
    return new WeeklyLimitReached({ message: LIMIT_REACHED_MESSAGES[feature] })
  }
}
