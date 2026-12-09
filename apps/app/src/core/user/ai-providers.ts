import { useQuery } from '@tanstack/react-query'

import { rpc } from '~/core/api/rpc'
import { useIsSignedIn } from '~/core/auth/auth'

export {
  type AiProvider,
  type ChatBlock,
  getChatBlock,
  getChatWriters,
  getProviderChoices,
  hasOwnAiProvider,
  isChatBlockError,
} from '@tamery/chat/access'

export const aiProvidersQueryOptions = rpc.ListAiProviders.queryOptions()

export const useAiProviders = () => {
  const isSignedIn = useIsSignedIn()
  const { data, isLoading } = useQuery({
    ...aiProvidersQueryOptions,
    enabled: isSignedIn,
  })
  return { aiProviders: data ?? [], isLoading }
}
