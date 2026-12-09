import { Effect } from 'effect'

import { posthog } from '~/core/analytics/posthog'
import { ApiClient } from '~/core/api/api'
import { queryClient } from '~/core/api/query-client'
import { rpc } from '~/core/api/rpc'

export const aiMemoryQueryOptions = rpc.GetAiMemory.queryOptions()

export const saveAiMemory = (memory: string) =>
  Effect.andThen(ApiClient, (api) => api.SetAiMemory({ memory })).pipe(
    Effect.tap(() =>
      Effect.sync(() => {
        queryClient.setQueryData(aiMemoryQueryOptions.queryKey, memory)
        posthog.capture('ai_memory_updated', { length: memory.length })
      })
    )
  )
