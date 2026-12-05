import { ApiRpcs } from '@tamery/api-contract/rpcs'
import { RPC_PATH } from '@tamery/shared/net/ports'
import { rpcProtocol } from '@tamery/shared/rpc/client'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { Context, Effect, Layer } from 'effect'
import type { RpcClientError } from 'effect/rpc'
import { RpcClient } from 'effect/rpc'

const getHeaders = createIsomorphicFn()
  .client(() => ({}))
  .server(() => ({ cookie: getRequest().headers.get('cookie') ?? '' }))

export class ApiClient extends Context.Service<
  ApiClient,
  RpcClient.FromGroup<typeof ApiRpcs, RpcClientError.RpcClientError>
>()('share/ApiClient') {
  static readonly layer = Layer.effect(this, RpcClient.make(ApiRpcs)).pipe(
    Layer.provide(
      rpcProtocol({
        headers: Effect.sync(getHeaders),
        url: `${import.meta.env.VITE_PUBLIC_API_URL}${RPC_PATH}`,
      })
    )
  )
}
