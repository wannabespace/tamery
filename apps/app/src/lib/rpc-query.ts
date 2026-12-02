import { runRpc, SilentFailures } from '@tamery/shared/rpc-client'
import type {
  QueryKey,
  UseMutationOptions,
  UseQueryOptions,
} from '@tanstack/react-query'
import { mutationOptions, queryOptions } from '@tanstack/react-query'
import { Effect, Stream } from 'effect'

interface CallOptions {
  readonly context?: { readonly silent?: boolean }
  readonly signal?: AbortSignal
}

type Input<I> = undefined extends I
  ? { readonly input?: undefined }
  : { readonly input: I }

type OptionalInput<I> = undefined extends I ? [input?: undefined] : [input: I]

interface UnaryUtils<I, A, E> {
  call: (...args: [...OptionalInput<I>, options?: CallOptions]) => Promise<A>
  key: (options?: { readonly input?: I }) => QueryKey
  mutationOptions: <TOnMutateResult = unknown>(
    options?: Omit<
      UseMutationOptions<A, E, I, TOnMutateResult>,
      'mutationFn' | 'mutationKey'
    > & { readonly context?: CallOptions['context'] }
  ) => UseMutationOptions<A, E, I, TOnMutateResult>
  queryKey: (
    ...args: undefined extends I ? [] : [options: { readonly input: I }]
  ) => QueryKey
  queryOptions: <TData = A>(
    ...args: undefined extends I
      ? [
          options?: Omit<UseQueryOptions<A, E, TData>, 'queryFn' | 'queryKey'> &
            Input<I> & { readonly context?: CallOptions['context'] },
        ]
      : [
          options: Omit<UseQueryOptions<A, E, TData>, 'queryFn' | 'queryKey'> &
            Input<I> & { readonly context?: CallOptions['context'] },
        ]
  ) => ReturnType<typeof queryOptions<A, E, TData>>
}

interface StreamUtils<I, A> {
  call: (
    ...args: [...OptionalInput<I>, options?: CallOptions]
  ) => Promise<AsyncIterable<A>>
}

export type RpcQueryTree<T> = {
  readonly [K in keyof T]: T[K] extends (
    input: infer I,
    ...rest: never[]
  ) => infer R
    ? R extends Effect.Effect<infer A, infer E, never>
      ? UnaryUtils<I, A, E>
      : R extends Stream.Stream<infer A, unknown, never>
        ? StreamUtils<I, A>
        : never
    : RpcQueryTree<T[K]> & { key: () => QueryKey }
}

const quiet = (options?: CallOptions) =>
  options?.context?.silent
    ? Effect.provideService(SilentFailures, true)
    : <A, E, R>(effect: Effect.Effect<A, E, R>) => effect

const queryKeyOf = (
  prefix: string,
  path: readonly string[],
  input: unknown
): QueryKey =>
  input === undefined ? [prefix, ...path] : [prefix, ...path, { input }]

const nest = <T>(target: unknown, prefix: string, path: readonly string[]): T =>
  new Proxy(
    {},
    {
      get: (_target, key) => {
        if (typeof key !== 'string') {
          return
        }
        const leaf = target as Record<string, unknown> &
          ((...args: unknown[]) => unknown)
        const run = (input: unknown, options?: CallOptions) =>
          (leaf as (input: unknown) => Effect.Effect<unknown, unknown>)(
            input
          ).pipe(quiet(options))
        switch (key) {
          case 'call': {
            return (input: unknown, options?: CallOptions) => {
              const result = (leaf as (input: unknown) => unknown)(input)
              return Effect.isEffect(result)
                ? runRpc(
                    (result as Effect.Effect<unknown, unknown>).pipe(
                      quiet(options)
                    ),
                    options
                  )
                : Promise.resolve(
                    Stream.toAsyncIterable(
                      (result as Stream.Stream<unknown, unknown>).pipe(
                        Stream.provideService(
                          SilentFailures,
                          !!options?.context?.silent
                        )
                      )
                    )
                  )
            }
          }
          case 'key': {
            return (options?: { input?: unknown }) =>
              queryKeyOf(prefix, path, options?.input)
          }
          case 'queryKey': {
            return (options?: { input?: unknown }) =>
              queryKeyOf(prefix, path, options?.input)
          }
          case 'queryOptions': {
            return ({
              context,
              input,
              ...rest
            }: Record<string, unknown> = {}) =>
              queryOptions({
                ...rest,
                queryFn: ({ signal }) =>
                  runRpc(
                    run(input, { context: context as CallOptions['context'] }),
                    {
                      signal,
                    }
                  ),
                queryKey: queryKeyOf(prefix, path, input),
              })
          }
          case 'mutationOptions': {
            return ({ context, ...rest }: Record<string, unknown> = {}) =>
              mutationOptions({
                ...rest,
                mutationFn: (input: unknown) =>
                  runRpc(
                    run(input, { context: context as CallOptions['context'] })
                  ),
                mutationKey: [prefix, ...path],
              })
          }
          default: {
            return nest(leaf[key], prefix, [...path, key])
          }
        }
      },
    }
  ) as T

export const rpcQueryUtils = <T>(client: T, prefix: string) =>
  nest<RpcQueryTree<T>>(client, prefix, [])
