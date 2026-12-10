import { MutationCache, QueryClient } from '@tanstack/react-query'

import { posthog } from './analytics/posthog'

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: { event?: string }
  }
}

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
  mutationCache: new MutationCache({
    onSettled: (_data, error, _variables, _context, mutation) => {
      if (mutation.meta?.event) {
        void posthog.capture(mutation.meta.event, { success: !error })
      }
    },
  }),
})
