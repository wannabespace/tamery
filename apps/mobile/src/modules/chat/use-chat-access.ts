import { getChatBlock, getChatWriters } from '@tamery/chat/access'
import { useQuery } from '@tanstack/react-query'

import { aiProvidersQuery, onlineAgentsQuery } from '~/core/chat/queries'

const NO_AGENTS: readonly string[] = []

export const useChatAccess = () => {
  const { data: providers, isLoading } = useQuery(aiProvidersQuery)
  const { data: online = NO_AGENTS } = useQuery(onlineAgentsQuery)
  if (isLoading || !providers) {
    return { block: null }
  }
  // WARN(contract): An agent answers here only through the desktop app it was added in, while that computer is online.
  const writers = getChatWriters(providers, online)
  return {
    block: writers.length === 0 ? getChatBlock(providers, online) : null,
  }
}
