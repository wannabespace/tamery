import { getChatBlock, getChatWriters } from '@tamery/chat/access'
import { useQuery } from '@tanstack/react-query'

import { aiProvidersQuery } from '~/core/chat/queries'

export const useChatAccess = () => {
  const { data: providers, isLoading } = useQuery(aiProvidersQuery)
  if (isLoading || !providers) {
    return { block: null, providers: [] }
  }
  // WARN(contract): A coding agent runs only in the desktop app, so no agent counts as a writer here.
  const writers = getChatWriters(providers, [])
  return {
    block: writers.length === 0 ? getChatBlock(providers) : null,
    providers,
  }
}
