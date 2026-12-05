import { ApiRpcs } from '@tamery/api-contract/rpcs'

import { handleError } from '~/utils/error'

import { ApiClient } from './api'
import { API_QUERY_KEY, queryClient } from './query-client'
import { rpcQueryUtils } from './rpc-query'
import { runtime } from './runtime'

export const rpc = rpcQueryUtils(ApiRpcs, ApiClient, runtime, API_QUERY_KEY)

const REPORTED_KEYS = new Set<unknown>([API_QUERY_KEY, 'auth', 'electron'])

const reportFailure = (
  key: readonly unknown[] | undefined,
  error: unknown,
  silent: boolean | undefined
) => {
  if (REPORTED_KEYS.has(key?.[0])) {
    void handleError(error, silent)
  }
}

queryClient.getQueryCache().subscribe((event) => {
  if (event.type === 'updated' && event.action.type === 'error') {
    reportFailure(
      event.query.queryKey,
      event.action.error,
      event.query.meta?.silent
    )
  }
})

queryClient.getMutationCache().subscribe((event) => {
  if (
    event.type === 'updated' &&
    event.action.type === 'error' &&
    !event.mutation.options.onError
  ) {
    reportFailure(
      event.mutation.options.mutationKey,
      event.action.error,
      event.mutation.meta?.silent
    )
  }
})
