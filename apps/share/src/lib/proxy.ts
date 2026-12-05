import { ProxyRpcs } from '@tamery/proxy/rpcs'
import { RPC_PATH } from '@tamery/shared/net/ports'
import { rpcProtocol } from '@tamery/shared/rpc/client'
import { Context, Layer } from 'effect'
import type { RpcClientError } from 'effect/rpc'
import { RpcClient } from 'effect/rpc'

export class ProxyClient extends Context.Service<
  ProxyClient,
  RpcClient.FromGroup<typeof ProxyRpcs, RpcClientError.RpcClientError>
>()('share/ProxyClient') {
  static readonly layer = Layer.effect(this, RpcClient.make(ProxyRpcs)).pipe(
    Layer.provide(
      rpcProtocol({
        url: `${import.meta.env.VITE_PUBLIC_PROXY_URL}${RPC_PATH}`,
      })
    )
  )
}
