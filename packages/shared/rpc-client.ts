import { Context, Effect, Layer, pipe, Predicate, Record, Scope } from 'effect'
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
}

/** WARN(security): Sent as real HTTP headers, never in the RPC envelope (`RpcClient.withHeaders`): servers read request info from the HTTP request alone. */
export const CallHeaders = Context.Reference<Record<string, string>>(
  'rpc/CallHeaders',
  { defaultValue: () => ({}) }
)

export const makeRpcClient = <R extends Rpc.Any>(
  group: RpcGroup.RpcGroup<R>,
  options: RpcClientOptions
) => {
  const protocol = Layer.effect(
    RpcClient.Protocol,
    HttpClient.HttpClient.pipe(
      Effect.flatMap((http) =>
        RpcClient.makeProtocolHttp(
          http.pipe(
            HttpClient.mapRequest(HttpClientRequest.prependUrl(options.url)),
            HttpClient.mapRequestEffect((request) =>
              Effect.gen(function* withHeaders() {
                const headers = yield* Effect.promise(
                  async () => (await options.headers?.()) ?? {}
                )
                return request.pipe(
                  HttpClientRequest.setHeaders(
                    pipe(headers, Record.filter(Predicate.isNotUndefined))
                  ),
                  HttpClientRequest.setHeaders(yield* CallHeaders),
                  HttpClientRequest.setHeader(
                    VERSION_HEADER,
                    options.version ?? RPC_MIN_VERSION
                  )
                )
              })
            ),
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
          )
        )
      )
    )
  ).pipe(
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
