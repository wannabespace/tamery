import type { LimitWait } from '@tamery/chat/limit-waits'
import { createLimitWaits } from '@tamery/chat/limit-waits'
import { createWebStorageValue } from 'seitu/web'
import { z } from 'zod'

import { posthog } from '~/core/analytics/posthog'

const limitWait = z.object({
  askedId: z.string(),
  connectionResourceId: z.string(),
  isAccepted: z.boolean(),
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

export const { acceptWait, getDue, stopWaiting, waitForLimit, waitIfLimited } =
  createLimitWaits({
    capture: (event, properties) => posthog.capture(event, properties),
    waits: limitWaitsValue,
  })

export const skipProvider = (
  chatId: string,
  { providerId, resumeAt }: LimitWait
) =>
  skippedProvidersValue.set((chats) => ({
    ...chats,
    [chatId]: { ...chats[chatId], [providerId]: resumeAt },
  }))

export const isProviderSkipped = (chatId: string, providerId: string) =>
  (skippedProvidersValue.get()[chatId]?.[providerId] ?? 0) > Date.now()

export const forgetLimits = (chatId: string) => {
  stopWaiting(chatId)
  skippedProvidersValue.set(({ [chatId]: _, ...chats }) => chats)
}
