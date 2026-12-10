import { createLimitResume } from '@tamery/chat/limit-waits'

import { getCollections } from '../collections'
import { capture } from './capture'
import { getChatInstance, toolRuns } from './client'
import { limitWaits } from './limit-waits'

export const resumeChat = createLimitResume({
  capture,
  getChat: getChatInstance,
  getCollections,
  proceed: toolRuns.proceed,
  waits: limitWaits,
})
