import { queryOptions } from '@tanstack/react-query'

export const agentsQuery = queryOptions({
  queryFn: async () => (await window.electron?.acp.agents()) ?? [],
  queryKey: ['acp', 'agents'],
})
