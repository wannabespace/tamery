import type { ListShares } from '@tamery/api/modules/shares/rpcs/list-shares'
import type { Rpc } from 'effect/rpc'

import { rpc } from '~/lib/rpc'

export type Share = Rpc.Success<typeof ListShares>[number]

export const sharesQueryOptions = rpc.ListShares.queryOptions({
  networkMode: 'online',
  staleTime: 0,
  throwOnError: false,
})
