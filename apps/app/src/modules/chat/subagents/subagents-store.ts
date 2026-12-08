import { memoize } from 'memoza'
import { createStore } from 'seitu'

import { posthog } from '~/core/analytics/posthog'

export type SubagentStatus = 'done' | 'failed' | 'running' | 'waiting'

export interface Subagent {
  chatId: string
  parentChatId: string
  status: SubagentStatus
  title: string
  toolCallId: string
}

export const subagentsStore = createStore<Subagent[]>([])

export const PARENT_CHAT = null

export const openSubagentStore = memoize((_resourceId: string) =>
  createStore<string | typeof PARENT_CHAT>(PARENT_CHAT)
)

export const setSubagentStatus = (chatId: string, status: SubagentStatus) =>
  subagentsStore.set((all) =>
    all.map((agent) => (agent.chatId === chatId ? { ...agent, status } : agent))
  )

export const resumeSubagent = (chatId: string) => {
  if (subagentsStore.get().some((agent) => agent.chatId === chatId)) {
    setSubagentStatus(chatId, 'running')
  }
}

export const openSubagent = (
  resourceId: string,
  chatId: string | typeof PARENT_CHAT
) => {
  openSubagentStore(resourceId).set(chatId)
  if (chatId !== PARENT_CHAT) {
    posthog.capture('ai_chat_subagent_opened')
  }
}
