import type { ChatAgent } from '@tamery/ai/message'

import { mutateOffline, useCollections } from '~/core/collections'

import type { Chat } from '../sync'
import { usePickedAgent } from './use-picked-agent'

export const useChatAgent = ({
  chat,
  chatId,
  connectionResourceId,
  isEmpty,
}: {
  chat: Chat | undefined
  chatId: string
  connectionResourceId: string
  isEmpty: boolean
}) => {
  const { chatsCollection } = useCollections()
  const offersAgents = !chat && isEmpty
  const { picked } = usePickedAgent(offersAgents)
  const agent: ChatAgent | null =
    chat?.agent ?? (picked && { id: picked.id, name: picked.name })
  return {
    agent,
    composerAgent: chat?.agent ?? (offersAgents ? ('offered' as const) : null),
    startChat: () => {
      if (chat || !agent) {
        return
      }
      const now = new Date()
      mutateOffline(() =>
        chatsCollection.insert({
          agent,
          compactAt: null,
          compaction: null,
          connectionResourceId,
          createdAt: now,
          id: chatId,
          parentChatId: null,
          pinnedAt: null,
          title: null,
          updatedAt: now,
        })
      )
    },
  }
}
