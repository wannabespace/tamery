import { createLimitResume } from '@tamery/chat/limit-waits'

import { posthog } from '~/core/analytics/posthog'
import { getCollections } from '~/core/collections'

import { getChatInstance, toolRuns } from '../session/chat-client'
import { limitWaitsValue } from './waits'

export const resumeChats = createLimitResume({
  capture: (event, properties) => posthog.capture(event, properties),
  getChat: getChatInstance,
  getCollections,
  proceed: toolRuns.proceed,
  waits: limitWaitsValue,
})
