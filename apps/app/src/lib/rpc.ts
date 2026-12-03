import type { ApiRpcs } from '@tamery/api/rpcs'
import type {
  RpcInputs as Inputs,
  RpcOutputs as Outputs,
} from '@tamery/shared/rpc-client'
import type { RpcGroup } from 'effect/rpc'

import { api } from './api'
import { API_QUERY_KEY } from './query-client'
import { rpcQueryUtils } from './rpc-query'

export const rpc = rpcQueryUtils(api, API_QUERY_KEY)

export type RpcInputs = Inputs<RpcGroup.Rpcs<typeof ApiRpcs>>
export type RpcOutputs = Outputs<RpcGroup.Rpcs<typeof ApiRpcs>>
