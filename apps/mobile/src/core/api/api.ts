import type { ApiRpcs } from '@tamery/api-contract/rpcs'
import { Context } from 'effect'
import type { RpcClient, RpcClientError } from 'effect/rpc'

export type Api = RpcClient.FromGroup<
  typeof ApiRpcs,
  RpcClientError.RpcClientError
>

export class ApiClient extends Context.Service<ApiClient, Api>()(
  'mobile/ApiClient'
) {}
