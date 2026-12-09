import { queryClient } from '~/core/api/query-client'
import { rpc } from '~/core/api/rpc'

export const AI_PROVIDERS_SCOPE = { id: 'ai-providers' }

export const refreshAi = () =>
  Promise.all([
    queryClient.invalidateQueries({
      queryKey: rpc.ListAiProviders.key(),
    }),
    queryClient.invalidateQueries({ queryKey: rpc.ListChatModels.key() }),
    queryClient.invalidateQueries({ queryKey: rpc.GetUsage.key() }),
  ])
