import { ApiRpcs } from '@tamery/api/rpcs'
import { RPC_PATH } from '@tamery/shared/ports'
import { makeRpcClient } from '@tamery/shared/rpc-client'
import { queryOptions } from '@tanstack/react-query'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { Effect } from 'effect'

import { handleUpdateRequired } from '~/utils/error'

const getHeaders = createIsomorphicFn()
  .client(() => ({}))
  .server(() => ({ cookie: getRequest().headers.get('cookie') ?? '' }))

export const api = makeRpcClient(ApiRpcs, {
  headers: getHeaders,
  onUpdateRequired: handleUpdateRequired,
  requestInit: { credentials: 'include' },
  url: `${import.meta.env.VITE_PUBLIC_API_URL}${RPC_PATH}`,
})

export const releasesQueryOptions = queryOptions({
  queryFn: ({ signal }) => Effect.runPromise(api.ListReleases(), { signal }),
  queryKey: ['releases'],
})

export const userCountQueryOptions = queryOptions({
  queryFn: ({ signal }) => Effect.runPromise(api.GetUserCount(), { signal }),
  queryKey: ['userCount'],
})
