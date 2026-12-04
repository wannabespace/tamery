import { ApiRpcs } from '@tamery/api/rpcs'
import { RPC_PATH } from '@tamery/shared/ports'
import { makeRpcClient } from '@tamery/shared/rpc-client'

import { handleError, handleUpdateRequired } from '~/utils/error'

import { bearerToken } from './auth'
import { API_QUERY_KEY, queryClient } from './query-client'
import { apiUrl } from './urls'

export const api = makeRpcClient(ApiRpcs, {
  headers: async () => ({
    Authorization: bearerToken.get()
      ? `Bearer ${bearerToken.get()}`
      : undefined,
    ...(window.electron && {
      'x-desktop': 'true',
      'x-desktop-version': await window.electron.versions.app(),
    }),
  }),
  onUpdateRequired: handleUpdateRequired,
  requestInit: { credentials: 'include' },
  url: `${apiUrl}${RPC_PATH}`,
  version: import.meta.env.VITE_APP_VERSION,
})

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
