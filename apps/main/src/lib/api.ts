import { ApiRpcs } from '@tamery/api/rpcs'
import { RPC_PATH } from '@tamery/shared/ports'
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
  url: `${import.meta.env.VITE_PUBLIC_API_URL}${RPC_PATH}`,
})

export const releasesQueryOptions = queryOptions({
  queryFn: ({ signal }) => runRpc(api.ListReleases(), { signal }),
  queryKey: ['releases'],
})

export const userCountQueryOptions = queryOptions({
  queryFn: ({ signal }) => runRpc(api.GetUserCount(), { signal }),
  queryKey: ['userCount'],
})
