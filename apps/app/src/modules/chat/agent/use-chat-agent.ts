import type { ChatAgent } from '@tamery/ai/message'
import { useSubscription } from 'seitu/react'

import { startedAgentChatsStore } from '../stores'
import type { Chat } from '../sync'
import { usePickedAgent } from './use-picked-agent'

export const useChatAgent = ({
  chat,
  chatId,
  isEmpty,
}: {
  chat: Chat | undefined
  chatId: string
  isEmpty: boolean
}) => {
  const started = useSubscription(startedAgentChatsStore, {
    selector: (chats) => chats[chatId] ?? null,
  })
  const offersAgents = !chat && !started && isEmpty
  const { picked } = usePickedAgent(offersAgents)
  const agent: ChatAgent | null =
    chat?.agent ?? started ?? (picked && { id: picked.id, name: picked.name })
  return {
    agent,
    composerAgent:
      chat?.agent ?? started ?? (offersAgents ? ('offered' as const) : null),
    startChat: () => {
      if (!chat && agent) {
        startedAgentChatsStore.set((chats) => ({ ...chats, [chatId]: agent }))
      }
    },
  }
}
