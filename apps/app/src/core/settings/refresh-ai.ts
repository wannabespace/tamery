import { orpc } from '~/lib/orpc'
import { queryClient } from '~/lib/query-client'

export const AI_PROVIDERS_SCOPE = { id: 'ai-providers' }

export const refreshAi = () =>
  Promise.all([
    queryClient.invalidateQueries({
      queryKey: orpc.account.aiProviders.key(),
    }),
    queryClient.invalidateQueries({ queryKey: orpc.ai.models.key() }),
    queryClient.invalidateQueries({ queryKey: orpc.usage.key() }),
  ])
