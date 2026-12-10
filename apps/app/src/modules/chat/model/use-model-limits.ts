import { useSubscription } from 'seitu/react'

import type { AiProvider } from '~/core/user/ai-providers'
import { getChatWriters } from '~/core/user/ai-providers'

import { limitWaitsValue, skippedProvidersValue } from '../limits/waits'
import { getModelLimit } from './limited-models'

export const useModelLimits = ({
  chatId,
  localAgentIds,
  pinned,
  providers,
}: {
  chatId: string
  localAgentIds: string[] | null | undefined
  pinned: AiProvider | undefined
  providers: readonly AiProvider[]
}) => {
  const waitingFor = useSubscription(limitWaitsValue, {
    selector: (waits) => waits[chatId]?.providerId,
  })
  const skipped = useSubscription(skippedProvidersValue, {
    selector: (chats) =>
      Object.entries(chats[chatId] ?? {}).flatMap(([id, until]) =>
        until > Date.now() ? id : []
      ),
  })
  const limitedIds = waitingFor ? [...skipped, waitingFor] : skipped
  const writers = getChatWriters(
    pinned ? [pinned] : providers,
    localAgentIds ?? null
  )
  return (model: { provider: string }) =>
    getModelLimit(writers, model, limitedIds)
}
