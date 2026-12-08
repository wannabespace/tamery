import { useQuery } from '@tanstack/react-query'

import { rpc } from '~/core/api/rpc'

import { agentsQuery } from '../agent/agents'

// WARN(contract): Never `staleTime: Infinity`: a series moves to a new version on the server, so focus and every answer refetch the names and prices shown.
export const chatModelsQuery = (agentIds: string[]) =>
  rpc.ListChatModels.queryOptions({ input: { agentIds }, staleTime: 60_000 })

export const useChatModels = () => {
  const { data: agents = [] } = useQuery({
    ...agentsQuery,
    enabled: !!window.electron,
  })
  return useQuery({
    ...chatModelsQuery(agents.map(({ id }) => id)),
    throwOnError: false,
  })
}
