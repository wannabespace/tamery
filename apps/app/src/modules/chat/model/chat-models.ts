import { useQuery } from '@tanstack/react-query'

import { orpc } from '~/lib/orpc'

import { agentsQuery } from '../agent/agents'

export const chatModelsQuery = (agentIds: string[]) =>
  orpc.ai.models.queryOptions({ input: { agentIds }, staleTime: Infinity })

export const useChatModels = () => {
  const { data: agents = [] } = useQuery({
    ...agentsQuery,
    enabled: !!window.electron,
  })
  return useQuery(chatModelsQuery(agents.map(({ id }) => id)))
}
