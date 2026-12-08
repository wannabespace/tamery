import {
  Effect,
  flow,
  identity,
  Layer,
  pipe,
  Predicate,
  Record,
  Schema,
} from 'effect'
import { FetchHttpClient, HttpClient, HttpClientRequest } from 'effect/http'
import { RpcClient, RpcSerialization } from 'effect/rpc'

import {
  RPC_MIN_VERSION,
  UPDATE_REQUIRED_STATUS,
  VERSION_HEADER,
} from './index'

export interface RpcProtocolOptions {
  readonly url: string
  /** WARN(contract): The app's own version, which picks Effect RPC over legacy oRPC; clients deployed with the api leave the default. */
  readonly version?: string
  readonly headers?: Effect.Effect<Record<string, string | undefined>>
  readonly requestInit?: globalThis.RequestInit
  readonly onUpdateRequired?: () => unknown
  readonly transformClient?: <E, R>(
    client: HttpClient.HttpClient.With<E, R>
  ) => HttpClient.HttpClient.With<E, R>
}

export const rpcProtocol = ({
  headers = Effect.succeed({}),
  requestInit = {},
  transformClient = identity,
  ...options
}: RpcProtocolOptions) => {
  const updateRequired = Effect.sync(() => options.onUpdateRequired?.())
  const askUpdateOnFailure = <S extends Schema.Top>(codec: S) =>
    codec.pipe(
      Schema.middlewareDecoding<S, S['DecodingServices']>((decoding) =>
        Effect.tapError(decoding, () => updateRequired)
      )
    )
  // WARN(contract): An answer this build cannot decode (a new error tag, literal or type) comes from a newer api, so it asks for an update like a 426.
  return Layer.effect(
    RpcClient.Protocol,
    Effect.map(Effect.service(RpcClient.Protocol), (protocol) =>
      RpcClient.Protocol.of({
        ...protocol,
        codecFor: (schema) => askUpdateOnFailure(protocol.codecFor(schema)),
      })
    )
  ).pipe(
    Layer.provide(
      RpcClient.layerProtocolHttp({
        transformClient: (client) =>
          // WARN(cast): `transformClient` must keep the error type, and `filterStatusOk` adds only the `HttpClientError` every HTTP client already has.
          client.pipe(
            HttpClient.mapRequestEffect((request) =>
              headers.pipe(
                Effect.map((values) =>
                  request.pipe(
                    HttpClientRequest.setHeaders(
                      pipe(values, Record.filter(Predicate.isNotUndefined))
                    ),
                    HttpClientRequest.setHeader(
                      VERSION_HEADER,
                      options.version ?? RPC_MIN_VERSION
                    )
                  )
                )
              )
            ),
            transformClient,
            HttpClient.tap((response) =>
              response.status === UPDATE_REQUIRED_STATUS
                ? updateRequired
                : Effect.void
            ),
            HttpClient.filterStatusOk,
            // WARN(security): `b3` and `traceparent` need every server's CORS preflight to allow them, and the Machine's does not.
            HttpClient.transformResponse(
              flow(
                Effect.provideService(
                  HttpClient.TracerPropagationEnabled,
                  false
                ),
                Effect.provideService(FetchHttpClient.RequestInit, requestInit)
              )
            )
          ) as typeof client,
        url: options.url,
      }).pipe(
        Layer.provide([FetchHttpClient.layer, RpcSerialization.layerNdjson])
      )
    )
  )
}
