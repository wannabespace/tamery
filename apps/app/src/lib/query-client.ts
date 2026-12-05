import {
  keepPreviousData,
  MutationCache,
  QueryCache,
  QueryClient,
} from '@tanstack/react-query'

import { failedAttempt } from './failed-attempt'
import { posthog } from './posthog'

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: {
      event?: string
      properties?: Properties | ((variables: never, data: never) => Properties)
      silent?: boolean
    }
    queryMeta: { silent?: boolean }
  }
}

type Properties = Record<string, unknown>

export const API_QUERY_KEY = 'api'

const recordAttempt = (error: unknown) => {
  if (error instanceof Error) {
    failedAttempt(error)
  }
}

export const queryClient = new QueryClient({
  defaultOptions: {
    mutations: { networkMode: 'always' },
    queries: {
      networkMode: 'always',
      placeholderData: keepPreviousData,
      retry: 0,
      staleTime: Number.POSITIVE_INFINITY,
      throwOnError: true,
    },
  },
  mutationCache: new MutationCache({
    onError: recordAttempt,
    onSettled: (data, error, variables, _context, mutation) => {
      const { event, properties } = mutation.meta ?? {}
      if (event) {
        posthog.capture(event, {
          ...(typeof properties === 'function'
            ? (properties as (variables: unknown, data: unknown) => Properties)(
                variables,
                data
              )
            : properties),
          success: !error,
        })
      }
    },
  }),
  queryCache: new QueryCache({ onError: recordAttempt }),
})

queryClient.setQueryDefaults([API_QUERY_KEY], {
  networkMode: 'online',
  staleTime: 0,
  throwOnError: false,
})
