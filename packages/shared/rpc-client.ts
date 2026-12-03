import {
  Cause,
  Context,
  Effect,
  Exit,
  Layer,
  Option,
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

type Child<
  Tag extends string,
  Prefix extends string,
> = Tag extends `${Prefix}${infer Rest}`
  ? Rest extends `${infer Head}.${string}`
    ? Head
    : Rest
  : never

export type RpcTree<
  R extends Rpc.Any,
  E = RpcClientError.RpcClientError,
  Prefix extends string = '',
> = {
  readonly [K in Child<R['_tag'], Prefix>]: `${Prefix}${K}` extends R['_tag']
    ? Leaf<Extract<R, { readonly _tag: `${Prefix}${K}` }>, E>
    : RpcTree<R, E, `${Prefix}${K}.`>
}

export type RpcOutputs<R extends Rpc.Any, Prefix extends string = ''> = {
  readonly [K in Child<R['_tag'], Prefix>]: `${Prefix}${K}` extends R['_tag']
    ? Rpc.SuccessChunk<
        Extract<R, { readonly _tag: `${Prefix}${K}` }>
      > extends never
      ? Rpc.Success<Extract<R, { readonly _tag: `${Prefix}${K}` }>>
      : Rpc.SuccessChunk<Extract<R, { readonly _tag: `${Prefix}${K}` }>>
    : RpcOutputs<R, `${Prefix}${K}.`>
}

export type RpcInputs<R extends Rpc.Any, Prefix extends string = ''> = {
  readonly [K in Child<R['_tag'], Prefix>]: `${Prefix}${K}` extends R['_tag']
    ? Rpc.Payload<Extract<R, { readonly _tag: `${Prefix}${K}` }>>
    : RpcInputs<R, `${Prefix}${K}.`>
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

const nest = <T>(path: readonly string[], leaf: (tag: string) => unknown): T =>
  new Proxy(Function.prototype, {
    apply: (_target, _this, args) =>
      (leaf(path.join('.')) as (...args: unknown[]) => unknown)(...args),
    get: (_target, key) =>
      typeof key === 'string' ? nest([...path, key], leaf) : undefined,
  }) as T

export const makeRpcClient = <R extends Rpc.Any>(
  group: RpcGroup.RpcGroup<R>,
  options: RpcClientOptions
): RpcTree<R> => {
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
  const client = Effect.runSync(
    Effect.cached(
      Scope.make().pipe(
        Effect.flatMap((scope) =>
          RpcClient.make(group).pipe(
            Scope.provide(scope),
            Effect.provide(protocol)
          )
        )
      )
    )
  )
  const invoke = (tag: string, payload: unknown, callOptions?: object) =>
    client.pipe(
      Effect.map((rpcs) =>
        (rpcs as unknown as Record<string, (...args: unknown[]) => unknown>)[
          tag
        ]?.(payload, callOptions)
      )
    )
  return nest([], (tag) => {
    const rpc = group.requests.get(tag) as Rpc.AnyWithProps | undefined
    const report = (cause: Cause.Cause<unknown>) =>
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
    if (rpc && RpcSchema.isStreamSchema(rpc.successSchema)) {
      return (payload: unknown, callOptions?: object) =>
        dropKeepAlive(
          Stream.unwrap(
            invoke(tag, payload, callOptions) as Effect.Effect<
              Stream.Stream<unknown, unknown>
            >
          )
        ).pipe(Stream.tapCause(report))
    }
    return (payload: unknown, callOptions?: object) =>
      invoke(tag, payload, callOptions).pipe(
        Effect.flatMap((call) => call as Effect.Effect<unknown, unknown>),
        Effect.tapCause(report)
      )
  })
}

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
