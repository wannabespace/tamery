import type { AppUIMessage } from '@tamery/ai/message'

import { usePickedAgent } from './use-picked-agent'

export const useChatAgent = (transcript: AppUIMessage[]) => {
  const chatAgent =
    transcript.find(({ metadata }) => metadata?.agent)?.metadata?.agent ?? null
  const offersAgents = !transcript.some(({ role }) => role === 'assistant')
  const { picked } = usePickedAgent(offersAgents)
  const agent = chatAgent ?? (picked && { id: picked.id, name: picked.name })
  return {
    agent,
    chatAgent,
    metadata: agent ? { agent } : undefined,
    offersAgents,
  }
}
