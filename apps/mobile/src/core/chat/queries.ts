import { queryOptions } from '@tanstack/react-query'
import { Effect } from 'effect'

import { ApiClient } from '../api/api'
import { queryClient } from '../query-client'
import { runtime } from '../runtime'

export const aiProvidersQuery = queryOptions({
  queryFn: () =>
    runtime.runPromise(
      Effect.andThen(ApiClient, (api) => api.ListAiProviders())
    ),
  queryKey: ['ai', 'providers'],
})

const ONLINE_POLL_MS = 30_000

export const onlineAgentsQuery = queryOptions({
  queryFn: () =>
    runtime.runPromise(
      Effect.andThen(ApiClient, (api) => api.ListOnlineAgents())
    ),
  queryKey: ['ai', 'online-agents'],
  refetchInterval: ONLINE_POLL_MS,
})

export const chatModelsQuery = queryOptions({
  queryFn: () =>
    runtime.runPromise(
      Effect.andThen(ApiClient, (api) => api.ListChatModels({ agentIds: [] }))
    ),
  queryKey: ['ai', 'models'],
})

export const creditsQuery = queryOptions({
  queryFn: () =>
    runtime.runPromise(Effect.andThen(ApiClient, (api) => api.GetCredits())),
  queryKey: ['ai', 'credits'],
})

export const chatCostQuery = (chatId: string) =>
  queryOptions({
    queryFn: () =>
      runtime.runPromise(
        Effect.andThen(ApiClient, (api) => api.GetChatCost({ chatId }))
      ),
    queryKey: ['ai', 'chat-cost', chatId],
    staleTime: 0,
  })

export const refreshAi = () =>
  queryClient.invalidateQueries({ queryKey: ['ai'] })
