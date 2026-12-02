import { queryOptions } from '@tanstack/react-query'

export const agentActivityQuery = queryOptions({
  queryFn: () => window.electron?.agentActivity.list(),
  queryKey: ['agent-activity'],
  refetchInterval: 2000,
})
