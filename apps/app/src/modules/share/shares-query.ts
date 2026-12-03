import type { RpcOutputs } from '~/lib/rpc'
import { rpc } from '~/lib/rpc'

export type Share = RpcOutputs['ListShares'][number]

export const sharesQueryOptions = rpc.ListShares.queryOptions({
  networkMode: 'online',
  staleTime: 0,
  throwOnError: false,
})
