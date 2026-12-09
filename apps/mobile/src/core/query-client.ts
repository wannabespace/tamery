import { QueryClient } from '@tanstack/react-query'

const CACHE_TIME_MS = 60_000

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      gcTime: CACHE_TIME_MS,
      refetchOnWindowFocus: false,
      retry: false,
      staleTime: CACHE_TIME_MS,
    },
  },
})
