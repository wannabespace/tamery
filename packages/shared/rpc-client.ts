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
import { RpcClient, RpcClientError, RpcSerialization } from 'effect/rpc'

import { RPC_MIN_VERSION, UPDATE_REQUIRED_STATUS, VERSION_HEADER } from './rpc'

export type Client<R extends Rpc.Any, E = RpcClientError.RpcClientError> = {
  readonly [Tag in R['_tag']]: RpcClient.RpcClient<
    Extract<R, { readonly _tag: Tag }>,
    E
  >[Tag]
}

export type RpcOutputs<R extends Rpc.Any> = {
  readonly [Tag in R['_tag']]: Rpc.SuccessChunk<
    Extract<R, { readonly _tag: Tag }>
  > extends never
    ? Rpc.Success<Extract<R, { readonly _tag: Tag }>>
    : Rpc.SuccessChunk<Extract<R, { readonly _tag: Tag }>>
}

export type RpcInputs<R extends Rpc.Any> = {
  readonly [Tag in R['_tag']]: Rpc.Payload<Extract<R, { readonly _tag: Tag }>>
}

export interface RpcClientOptions {
  readonly url: string
  /** WARN(contract): The app's own version, which picks Effect RPC over legacy oRPC; clients deployed with the api leave the default. */
  readonly version?: string
  readonly headers?: () =>
    | Promise<Record<string, string | undefined>>
    | Record<string, string | undefined>
  readonly requestInit?: globalThis.RequestInit
  readonly onFailure?: (failure: unknown, silent: boolean) => unknown
  readonly onUpdateRequired?: () => unknown
}

/** WARN(security): Sent as real HTTP headers, never in the RPC envelope (`RpcClient.withHeaders`): servers read request info from the HTTP request alone. */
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
                return HttpClientRequest.setHeaders(request, {
                  ...Record.getSomes(
                    pipe(headers, Record.map(Option.fromUndefinedOr))
                  ),
                  ...(yield* CallHeaders),
                  [VERSION_HEADER]: options.version ?? RPC_MIN_VERSION,
                })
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
  const client = Effect.runSync(
    RpcClient.make(group).pipe(
      Effect.provide(protocol),
      Scope.provide(Scope.makeUnsafe())
    )
  )
  if (!options.onFailure) {
    return client
  }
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
  // WARN(cast): A call looked up by a runtime tag is untyped, and the wrapper keeps each call's own signature.
  return pipe(
    client as unknown as Record<string, (...args: never[]) => unknown>,
    Record.map((call, tag) => (...args: never[]) => {
      const result = call(...args)
      return Stream.isStream(result)
        ? Stream.tapCause(result, report(tag))
        : Effect.tapCause(
            result as Effect.Effect<unknown, unknown>,
            report(tag)
          )
    })
  ) as unknown as Client<R>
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
