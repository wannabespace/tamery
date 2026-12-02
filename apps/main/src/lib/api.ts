import { ApiRpcs } from '@tamery/api/rpcs'
import { makeRpcClient, runRpc } from '@tamery/shared/rpc-client'
import { queryOptions } from '@tanstack/react-query'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'

const getHeaders = createIsomorphicFn()
  .client(() => ({}))
  .server(() => ({ cookie: getRequest().headers.get('cookie') ?? '' }))

export const api = makeRpcClient(ApiRpcs, {
  headers: getHeaders,
  requestInit: { credentials: 'include' },
  url: `${import.meta.env.VITE_PUBLIC_API_URL}/rpc`,
})

export const releasesQueryOptions = queryOptions({
  queryFn: ({ signal }) => runRpc(api.releases(), { signal }),
  queryKey: ['releases'],
})

export const userCountQueryOptions = queryOptions({
  queryFn: ({ signal }) => runRpc(api.userCount(), { signal }),
  queryKey: ['userCount'],
})
