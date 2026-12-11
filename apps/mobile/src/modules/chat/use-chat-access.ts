import { getChatBlock, getChatWriters } from '@tamery/chat/access'
import { useQuery } from '@tanstack/react-query'

import { aiProvidersQuery } from '~/core/chat/queries'

export const useChatAccess = () => {
  const { data: providers, isLoading } = useQuery(aiProvidersQuery)
  if (isLoading || !providers) {
    return { block: null }
  }
  // WARN(contract): This app pairs with no computer yet, so no agent counts as a writer here and one ranked first blocks as offline.
  const writers = getChatWriters(providers, [])
  return { block: writers.length === 0 ? getChatBlock(providers, []) : null }
}
