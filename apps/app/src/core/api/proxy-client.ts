import { ProxyRpcs } from '@tamery/proxy/rpcs'
import { PROXY_ERROR_MESSAGE } from '@tamery/shared/constants'
import { RPC_PATH } from '@tamery/shared/net/ports'
import { rpcProtocol } from '@tamery/shared/rpc/client'
import { Context, Effect, Layer, Predicate } from 'effect'
import type { RpcClientError } from 'effect/rpc'
import { RpcClient } from 'effect/rpc'

import { handleUpdateRequired } from '~/utils/error'

import { bearerToken } from '../auth/auth'
import { proxyUrl } from './urls'

export class ProxyClient extends Context.Service<
  ProxyClient,
  RpcClient.FromGroup<typeof ProxyRpcs, RpcClientError.RpcClientError>
>()('app/ProxyClient') {
  static readonly layer = Layer.effect(this, RpcClient.make(ProxyRpcs)).pipe(
    Layer.provide(
      rpcProtocol({
        headers: Effect.sync(() => {
          const token = bearerToken.get()
          return { Authorization: token ? `Bearer ${token}` : undefined }
        }),
        onUpdateRequired: handleUpdateRequired,
        // WARN(security): The proxy refuses a cookie from any page but the web app's; the desktop's `file:` page signs in by bearer alone.
        requestInit: { credentials: window.electron ? 'omit' : 'include' },
        url: `${proxyUrl}${RPC_PATH}`,
        version: import.meta.env.VITE_APP_VERSION,
      })
    )
  )
}

const isClientError = (
  error: unknown
): error is RpcClientError.RpcClientError =>
  Predicate.isTagged(error, 'RpcClientError')

export const catchProxyUnreachable = <A, E, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.catchIf(isClientError, (cause) =>
      Effect.fail(new Error(PROXY_ERROR_MESSAGE, { cause }))
    )
  )
