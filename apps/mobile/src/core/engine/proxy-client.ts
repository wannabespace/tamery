import type { QueryRpcs } from '@tamery/proxy/rpcs'
import { Context } from 'effect'
import type { RpcClient, RpcClientError } from 'effect/rpc'

export class ProxyClient extends Context.Service<
  ProxyClient,
  RpcClient.FromGroup<typeof QueryRpcs, RpcClientError.RpcClientError>
>()('mobile/ProxyClient') {}
