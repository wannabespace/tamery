import type { ListShares } from '@tamery/api-contract/shares/list-shares'
import type { Rpc } from 'effect/rpc'

import { rpc } from '~/core/api/rpc'

export type Share = Rpc.Success<typeof ListShares>[number]

export const sharesQueryOptions = rpc.ListShares.queryOptions({
  networkMode: 'online',
  staleTime: 0,
  throwOnError: false,
})
