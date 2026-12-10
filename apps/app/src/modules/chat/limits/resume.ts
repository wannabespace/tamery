import { createLimitResume } from '@tamery/chat/limit-waits'

import { posthog } from '~/core/analytics/posthog'
import { getCollections } from '~/core/collections'

import { getChatInstance, toolRuns } from '../session/chat-client'
import { limitWaitsValue } from './waits'

const resume = createLimitResume({
  capture: (event, properties) => posthog.capture(event, properties),
  getChat: getChatInstance,
  getCollections,
  proceed: toolRuns.proceed,
  waits: limitWaitsValue,
})

// WARN(race): Every window wakes at once and the lock lasts the whole turn, so only one sends the chat on.
const resumeAlone = (chatId: string) =>
  navigator.locks.request(
    `tamery:chat-limit:${chatId}`,
    { ifAvailable: true },
    (lock) => (lock ? resume(chatId) : Promise.resolve())
  )

export const resumeChats = (chatIds: string[]) =>
  Promise.all(chatIds.map(resumeAlone))
