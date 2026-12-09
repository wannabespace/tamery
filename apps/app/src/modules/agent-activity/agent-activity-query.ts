import { queryOptions, useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'

import { queryClient } from '~/core/api/query-client'

export const agentActivityQuery = queryOptions({
  queryFn: () => window.electron?.agentActivity.list(),
  queryKey: ['agent-activity'],
})

export const useAgentActivity = () => {
  useEffect(
    () =>
      window.electron?.agentActivity.onChanged(() => {
        void queryClient.invalidateQueries(agentActivityQuery)
      }),
    []
  )
  return useQuery(agentActivityQuery)
}
