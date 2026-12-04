import type { ApiRpcs } from '@tamery/api/rpcs'
import type { RpcGroup } from 'effect/rpc'

import { api } from './api'
import { API_QUERY_KEY } from './query-client'
import { rpcQueryUtils } from './rpc-query'

export const rpc = rpcQueryUtils<RpcGroup.Rpcs<typeof ApiRpcs>>(
  api,
  API_QUERY_KEY
)
