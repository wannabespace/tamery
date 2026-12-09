import { ApiRpcs } from '@tamery/api-contract/rpcs'
import { RPC_PATH } from '@tamery/shared/net/ports'
import { rpcProtocol } from '@tamery/shared/rpc/client'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { Context, Effect, Layer, ManagedRuntime } from 'effect'
import type { RpcClientError } from 'effect/rpc'
import { RpcClient } from 'effect/rpc'

import { handleUpdateRequired } from '~/utils/error'

const getHeaders = createIsomorphicFn()
  .client(() => ({}))
  .server(() => ({ cookie: getRequest().headers.get('cookie') ?? '' }))

type Api = RpcClient.FromGroup<typeof ApiRpcs, RpcClientError.RpcClientError>

export class ApiClient extends Context.Service<ApiClient, Api>()(
  'main/ApiClient'
) {
  static readonly layer = Layer.effect(this, RpcClient.make(ApiRpcs)).pipe(
    Layer.provide(
      rpcProtocol({
        headers: Effect.sync(getHeaders),
        onUpdateRequired: handleUpdateRequired,
        requestInit: { credentials: 'include' },
        url: `${import.meta.env.VITE_PUBLIC_API_URL}${RPC_PATH}`,
      })
    )
  )
}

export const runtime = ManagedRuntime.make(ApiClient.layer)

import.meta.hot?.dispose(() => runtime.dispose())

export const callApi = <A, E>(
  call: (api: Api) => Effect.Effect<A, E>,
  options?: { readonly signal?: AbortSignal }
) => runtime.runPromise(Effect.andThen(ApiClient, call), options)
