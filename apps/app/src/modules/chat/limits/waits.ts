import type { LimitWait } from '@tamery/chat/limit-waits'
import { createLimitWaits } from '@tamery/chat/limit-waits'
import { createWebStorageValue } from 'seitu/web'
import { z } from 'zod'

import { posthog } from '~/core/analytics/posthog'

import { chatModelOptions } from '../stores'

const limitWait = z.object({
  answerIds: z.array(z.string()).readonly(),
  askedId: z.string(),
  connectionResourceId: z.string(),
  isAccepted: z.boolean(),
  pick: chatModelOptions.extend({ model: z.string() }),
  providerId: z.string(),
  resetsAt: z.number().nullable(),
  resumeAt: z.number(),
})

export const limitWaitsValue = createWebStorageValue({
  defaultValue: {} as Record<string, LimitWait>,
  key: 'chat-limit-waits',
  schema: z.record(z.string(), limitWait),
  type: 'localStorage',
})

export const skippedProvidersValue = createWebStorageValue({
  defaultValue: {} as Record<string, Record<string, number>>,
  key: 'chat-skipped-providers',
  schema: z.record(z.string(), z.record(z.string(), z.number())),
  type: 'localStorage',
})

export const {
  acceptWait,
  forgetLimits,
  getDue,
  getSkipped,
  learnReset,
  skipProvider,
  stopWaiting,
  waitForLimit,
  waitIfLimited,
} = createLimitWaits({
  capture: (event, properties) => posthog.capture(event, properties),
  skipped: skippedProvidersValue,
  waits: limitWaitsValue,
})
