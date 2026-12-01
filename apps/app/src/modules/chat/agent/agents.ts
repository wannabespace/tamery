import { queryOptions } from '@tanstack/react-query'

const DETECT_STALE_MS = 30_000

export const unavailablePresetsQuery = queryOptions({
  queryFn: async (): Promise<Record<string, string>> =>
    (await window.electron?.acp.detect()) ?? {},
  queryKey: ['acp', 'detect'],
  staleTime: DETECT_STALE_MS,
  throwOnError: false,
})

export const agentsQuery = queryOptions({
  queryFn: () => window.electron?.acp.agents() ?? Promise.resolve([]),
  queryKey: ['acp', 'agents'],
})
