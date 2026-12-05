import { ApiRpcs } from '@tamery/api-contract/rpcs'

import { handleError } from '~/utils/error'

import { ApiClient } from './api'
import { API_QUERY_KEY, queryClient } from './query-client'
import { rpcQueryUtils } from './rpc-query'
import { runtime } from './runtime'

export const rpc = rpcQueryUtils(ApiRpcs, ApiClient, runtime, API_QUERY_KEY)

const reportFailure = (
  key: readonly unknown[] | undefined,
  error: unknown,
  silent: boolean | undefined
) => {
  if (key?.[0] === API_QUERY_KEY) {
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
  if (event.type === 'updated' && event.action.type === 'error') {
    reportFailure(
      event.mutation.options.mutationKey,
      event.action.error,
      event.mutation.meta?.silent
    )
  }
})
