import type { DefaultError, UseMutationOptions } from '@tanstack/react-query'
import {
  keepPreviousData,
  MutationCache,
  QueryCache,
  QueryClient,
} from '@tanstack/react-query'

import { posthog } from '../analytics/posthog'
import { failedAttempt } from './failed-attempt'

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: {
      event?: string
      properties?:
        | Properties
        | ((variables: unknown, data: unknown) => Properties)
      silent?: boolean
    }
    queryMeta: { silent?: boolean }
  }
}

type Properties = Record<string, unknown>

export const trackMutation = <
  TData,
  TVariables,
  TError = DefaultError,
  TContext = unknown,
>(
  event: string,
  properties: (variables: TVariables, data: TData | undefined) => Properties,
  options: UseMutationOptions<TData, TError, TVariables, TContext>
): UseMutationOptions<TData, TError, TVariables, TContext> => ({
  ...options,
  meta: {
    ...options.meta,
    event,
    properties: properties as (variables: unknown, data: unknown) => Properties,
  },
})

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
        try {
          posthog.capture(event, {
            ...(typeof properties === 'function'
              ? properties(variables, data)
              : properties),
            success: !error,
          })
        } catch (error_) {
          void posthog.captureException(error_)
        }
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
