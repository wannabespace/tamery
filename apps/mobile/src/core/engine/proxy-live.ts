import { QueryRpcs } from '@tamery/proxy/rpcs'
import { RPC_PATH } from '@tamery/shared/net/ports'
import { rpcProtocol } from '@tamery/shared/rpc/client'
import { Effect, Layer } from 'effect'
import { FetchHttpClient, HttpClient } from 'effect/http'
import { RpcClient } from 'effect/rpc'
import { fetch as streamingFetch } from 'expo/fetch'

import { ProxyClient } from './proxy-client'

export interface ProxyOptions {
  bearer: Effect.Effect<string | undefined>
  onUpdateRequired?: () => unknown
  url: string
  version?: string
}

export const proxyLayer = ({
  bearer,
  onUpdateRequired,
  url,
  version,
}: ProxyOptions) =>
  Layer.effect(ProxyClient, RpcClient.make(QueryRpcs)).pipe(
    Layer.provide(
      rpcProtocol({
        headers: bearer.pipe(
          Effect.map((token) => ({
            Authorization: token ? `Bearer ${token}` : undefined,
          }))
        ),
        onUpdateRequired,
        // WARN(security): The proxy refuses a cookie from any page but the web app's: a bearer request carries none.
        requestInit: { credentials: 'omit' },
        // WARN(engine): React Native's global fetch never resolves an Effect RPC response (no readable body stream); expo's does.
        transformClient: (client) =>
          HttpClient.transformResponse(
            client,
            Effect.provideService(
              FetchHttpClient.Fetch,
              // WARN(cast): expo's fetch is the web fetch minus the statics `typeof fetch` carries.
              streamingFetch as unknown as typeof globalThis.fetch
            )
          ),
        url: `${url}${RPC_PATH}`,
        version,
      })
    )
  )
