import { Effect, identity, Layer, pipe, Predicate, Record, Scope } from 'effect'
import { FetchHttpClient, HttpClient, HttpClientRequest } from 'effect/http'
import type { Rpc, RpcGroup } from 'effect/rpc'
import { RpcClient, RpcSerialization } from 'effect/rpc'

import { RPC_MIN_VERSION, UPDATE_REQUIRED_STATUS, VERSION_HEADER } from './rpc'

export interface RpcClientOptions {
  readonly url: string
  /** WARN(contract): The app's own version, which picks Effect RPC over legacy oRPC; clients deployed with the api leave the default. */
  readonly version?: string
  readonly headers?: () =>
    | Promise<Record<string, string | undefined>>
    | Record<string, string | undefined>
  readonly requestInit?: globalThis.RequestInit
  readonly onUpdateRequired?: () => unknown
  readonly transformClient?: <E, R>(
    client: HttpClient.HttpClient.With<E, R>
  ) => HttpClient.HttpClient.With<E, R>
}

export const makeRpcClient = <R extends Rpc.Any>(
  group: RpcGroup.RpcGroup<R>,
  { transformClient = identity, ...options }: RpcClientOptions
) => {
  const protocol = RpcClient.layerProtocolHttp({
    transformClient: (client) =>
      // WARN(cast): `transformClient` must keep the error type, and `filterStatusOk` adds only the `HttpClientError` every HTTP client already has.
      client.pipe(
        HttpClient.mapRequestEffect((request) =>
          Effect.map(
            Effect.promise(async () => (await options.headers?.()) ?? {}),
            (headers) =>
              request.pipe(
                HttpClientRequest.setHeaders(
                  pipe(headers, Record.filter(Predicate.isNotUndefined))
                ),
                HttpClientRequest.setHeader(
                  VERSION_HEADER,
                  options.version ?? RPC_MIN_VERSION
                )
              )
          )
        ),
        transformClient,
        HttpClient.tap((response) =>
          response.status === UPDATE_REQUIRED_STATUS
            ? Effect.sync(() => options.onUpdateRequired?.())
            : Effect.void
        ),
        HttpClient.filterStatusOk,
        // WARN(security): `b3` and `traceparent` need every server's CORS preflight to allow them, and the Machine's does not.
        HttpClient.transformResponse(
          Effect.provideService(HttpClient.TracerPropagationEnabled, false)
        )
      ) as typeof client,
    url: options.url,
  }).pipe(
    Layer.provide([
      FetchHttpClient.layer.pipe(
        Layer.provide(
          Layer.succeed(FetchHttpClient.RequestInit, options.requestInit ?? {})
        )
      ),
      RpcSerialization.layerNdjson,
    ])
  )
  // WARN(engine): Lives as long as the page or process, so its scope is never closed.
  return Effect.runSync(
    RpcClient.make(group).pipe(
      Effect.provide(protocol),
      Scope.provide(Scope.makeUnsafe())
    )
  )
}
