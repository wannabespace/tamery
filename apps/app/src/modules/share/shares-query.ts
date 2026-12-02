import type { RpcOutputs } from '~/lib/rpc'
import { rpc } from '~/lib/rpc'

export type Share = RpcOutputs['shares']['list'][number]

export const sharesQueryOptions = rpc.shares.list.queryOptions({
  networkMode: 'online',
  staleTime: 0,
  throwOnError: false,
})
