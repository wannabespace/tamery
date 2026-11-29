import type { ORPCOutputs } from '~/lib/orpc'
import { orpc } from '~/lib/orpc'

export type Share = ORPCOutputs['shares']['list'][number]

export const sharesQueryOptions = orpc.shares.list.queryOptions({
  networkMode: 'online',
  staleTime: 0,
  throwOnError: false,
})
