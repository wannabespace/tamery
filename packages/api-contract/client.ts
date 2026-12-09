import { Context } from 'effect'
import type { RpcClient, RpcClientError } from 'effect/rpc'

import type { ApiRpcs } from './rpcs'

export type Api = RpcClient.FromGroup<
  typeof ApiRpcs,
  RpcClientError.RpcClientError
>

export class ApiClient extends Context.Service<ApiClient, Api>()('ApiClient') {}
