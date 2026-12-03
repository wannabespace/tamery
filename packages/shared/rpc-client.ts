import {
  Cause,
  Context,
  Effect,
  Exit,
  Layer,
  Option,
  pipe,
  Record,
  Scope,
  Stream,
} from 'effect'
import { FetchHttpClient, HttpClient, HttpClientRequest } from 'effect/http'
import type { Rpc, RpcGroup } from 'effect/rpc'
import {
  RpcClient,
  RpcClientError,
  RpcSchema,
  RpcSerialization,
} from 'effect/rpc'

import type { KEEP_ALIVE } from './rpc'
import {
  dropKeepAlive,
  RPC_PROTOCOL,
  RPC_PROTOCOL_HEADER,
  UPDATE_REQUIRED_STATUS,
} from './rpc'

type Leaf<R extends Rpc.Any, E> =
  RpcClient.RpcClient.Result<R, E, false, false> extends Stream.Stream<
    infer A,
    infer Failure,
    infer Requirements
  >
    ? (
        input: Rpc.PayloadConstructor<R>,
        options?: RpcClient.RpcClient.Options<R, false, false>
      ) => Stream.Stream<Exclude<A, typeof KEEP_ALIVE>, Failure, Requirements>
    : RpcClient.RpcClient<R, E>[R['_tag']]

export type Client<R extends Rpc.Any, E = RpcClientError.RpcClientError> = {
  readonly [Tag in R['_tag']]: Leaf<Extract<R, { readonly _tag: Tag }>, E>
}

export type RpcOutputs<R extends Rpc.Any> = {
  readonly [Tag in R['_tag']]: Rpc.SuccessChunk<
    Extract<R, { readonly _tag: Tag }>
  > extends never
    ? Rpc.Success<Extract<R, { readonly _tag: Tag }>>
    : Exclude<
        Rpc.SuccessChunk<Extract<R, { readonly _tag: Tag }>>,
        typeof KEEP_ALIVE
      >
}

export type RpcInputs<R extends Rpc.Any> = {
  readonly [Tag in R['_tag']]: Rpc.Payload<Extract<R, { readonly _tag: Tag }>>
}

export interface RpcClientOptions {
  readonly url: string
  readonly headers?: () =>
    | Promise<Record<string, string | undefined>>
    | Record<string, string | undefined>
  readonly requestInit?: globalThis.RequestInit
  readonly onFailure?: (failure: unknown, silent: boolean) => unknown
  readonly onUpdateRequired?: () => unknown
}

/** WARN(security): Sent as real HTTP headers, never in the RPC envelope: servers read request info from the HTTP request alone. */
export const CallHeaders = Context.Reference<Record<string, string>>(
  'rpc/CallHeaders',
  { defaultValue: () => ({}) }
)

export const SilentFailures = Context.Reference<boolean>('rpc/SilentFailures', {
  defaultValue: () => false,
})

export const makeRpcClient = <R extends Rpc.Any>(
  group: RpcGroup.RpcGroup<R>,
  options: RpcClientOptions
): Client<R> => {
  // WARN(engine): `layerProtocolHttp` posts to `url + '/'`, which Hono's strict routes and desktop's machine path check refuse, so each request is reset to `url`.
  const protocol = RpcClient.layerProtocolHttp({
    // WARN(cast): The fetch client already fails with `HttpClientError`, which `transformClient`'s generic signature cannot know.
    transformClient: <Failure, Requirement>(
      client: HttpClient.HttpClient.With<Failure, Requirement>
    ) =>
      client.pipe(
        HttpClient.mapRequestEffect((request) =>
          Effect.gen(function* withHeaders() {
            const headers = yield* Effect.promise(
              async () => (await options.headers?.()) ?? {}
            )
            const callHeaders = yield* CallHeaders
            return HttpClientRequest.setHeaders(
              HttpClientRequest.setUrl(request, options.url),
              {
                ...Object.fromEntries(
                  Object.entries(headers).filter(
                    (entry): entry is [string, string] => entry[1] !== undefined
                  )
                ),
                ...callHeaders,
                [RPC_PROTOCOL_HEADER]: String(RPC_PROTOCOL),
              }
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
      ) as HttpClient.HttpClient.With<Failure, Requirement>,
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
  // WARN(cast): `RpcClient.make` types its calls by the group, but a call looked up by a runtime tag is untyped.
  const client = Effect.runSync(
    RpcClient.make(group).pipe(
      Effect.provide(protocol),
      Scope.provide(Scope.makeUnsafe())
    )
  ) as unknown as Record<
    string,
    (payload: unknown, options?: object) => unknown
  >
  const report = (tag: string) => (cause: Cause.Cause<unknown>) =>
    Cause.hasInterruptsOnly(cause)
      ? Effect.void
      : Effect.andThen(SilentFailures, (silent) =>
          Effect.sync(() =>
            options.onFailure?.(
              Cause.findErrorOption(cause).pipe(
                Option.getOrElse(
                  () =>
                    new RpcClientError.RpcClientError({
                      reason: new RpcClientError.RpcClientDefect({
                        cause: Cause.squash(cause),
                        message: `${tag} failed unexpectedly`,
                      }),
                    })
                )
              ),
              silent
            )
          )
        )
  return pipe(
    client,
    Record.map((call, tag) =>
      RpcSchema.isStreamSchema(
        (group.requests.get(tag) as unknown as Rpc.AnyWithProps).successSchema
      )
        ? (payload: unknown, callOptions?: object) =>
            dropKeepAlive(
              call(payload, callOptions) as Stream.Stream<unknown, unknown>
            ).pipe(Stream.tapCause(report(tag)))
        : (payload: unknown, callOptions?: object) =>
            (
              call(payload, callOptions) as Effect.Effect<unknown, unknown>
            ).pipe(Effect.tapCause(report(tag)))
    )
  ) as unknown as Client<R>
}

// WARN(cast): `RpcClient.Flat` keeps keep-alive in a stream's element type, which `makeRpcClient` already drops.
export const toFlatClient = <R extends Rpc.Any>(client: Client<R>) =>
  ((tag: string, payload: unknown, options?: object) =>
    (
      client as unknown as Record<
        string,
        (payload: unknown, options?: object) => unknown
      >
    )[tag]?.(payload, options)) as unknown as RpcClient.RpcClient.Flat<
    R,
    RpcClientError.RpcClientError
  >

/** WARN(contract): Rejects with the failure itself, never a wrapper, so callers match it by `_tag`. */
export const runRpc = async <A, E>(
  effect: Effect.Effect<A, E>,
  options?: { readonly signal?: AbortSignal }
) => {
  const exit = await Effect.runPromiseExit(effect, options)
  if (Exit.isSuccess(exit)) {
    return exit.value
  }
  throw Cause.squash(exit.cause)
}
