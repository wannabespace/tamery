import { error } from '@orpc/contract'

import type { MeteredFeature } from '../usage'
import { FREE_CHAT_TURNS_PER_DAY } from '../usage'

const LIMIT_REACHED_MESSAGES = {
  complete:
    'Weekly AI autocomplete limit reached. Upgrade to Pro for unlimited suggestions.',
  filters:
    'You have reached the free AI usage limit. Please subscribe to a Pro plan to continue using AI features.',
} as const satisfies Partial<Record<MeteredFeature, string>>

export type WeeklyLimitedFeature = keyof typeof LIMIT_REACHED_MESSAGES

export class AiBudgetSpent extends error('AI_BUDGET_SPENT', {
  message:
    "You've used this month's included AI budget and your credits. Add credits or turn on auto top-up to keep going.",
}) {
  static readonly status = 429
}

const KEEP_GOING =
  'To keep going now, subscribe to Pro to use its AI budget and credits, or add your own key under Your providers in Settings → AI.'

const FREE_CHAT_SPENT_MESSAGES = {
  paused: `Free AI replies are paused for everyone until 00:00 UTC. ${KEEP_GOING}`,
  used: `You've used today's ${FREE_CHAT_TURNS_PER_DAY} free AI replies. They come back at 00:00 UTC. ${KEEP_GOING}`,
}

export class FreeChatSpent extends AiBudgetSpent {
  constructor(reason: keyof typeof FREE_CHAT_SPENT_MESSAGES) {
    super({ message: FREE_CHAT_SPENT_MESSAGES[reason] })
  }
}

export class NoAiProvider extends error('NO_AI_PROVIDER', {
  message:
    'None of your AI providers can answer here. Turn one on or add one in Settings → AI, or buy Tamery credits.',
}) {
  static readonly status = 403
}

export class PaidCallsBusy extends error('TOO_MANY_REQUESTS', {
  message:
    'Tamery AI is already answering several of your requests. Try again once one of them finishes.',
}) {
  static readonly status = 429
}

export class StripeNotConfigured extends error('INTERNAL_SERVER_ERROR', {
  message: 'Stripe is not configured',
}) {
  static readonly status = 500
}

export class WeeklyLimitReached extends error('TOO_MANY_REQUESTS') {
  static readonly status = 429

  constructor(feature: WeeklyLimitedFeature) {
    super({ message: LIMIT_REACHED_MESSAGES[feature] })
  }
}
