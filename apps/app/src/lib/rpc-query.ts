import { runRpc, SilentFailures } from '@tamery/shared/rpc-client'
import type {
  QueryKey,
  UseMutationOptions,
  UseQueryOptions,
} from '@tanstack/react-query'
import { mutationOptions, queryOptions } from '@tanstack/react-query'
import { Effect, pipe, Record, Stream } from 'effect'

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

export type RpcQueryClient<T> = {
  readonly [K in keyof T]: T[K] extends (
    input: infer I,
    ...rest: never[]
  ) => infer R
    ? R extends Effect.Effect<infer A, infer E, never>
      ? UnaryUtils<I, A, E>
      : R extends Stream.Stream<infer A, unknown, never>
        ? StreamUtils<I, A>
        : never
    : never
}

const quiet = (options?: CallOptions) =>
  options?.context?.silent
    ? Effect.provideService(SilentFailures, true)
    : <A, E, R>(effect: Effect.Effect<A, E, R>) => effect

const queryKeyOf = (prefix: string, tag: string, input: unknown): QueryKey =>
  input === undefined ? [prefix, tag] : [prefix, tag, { input }]

export const rpcQueryUtils = <T extends object>(client: T, prefix: string) =>
  pipe(
    client as Record<string, (input: unknown) => unknown>,
    Record.map((leaf, tag) => {
      const run = (input: unknown, options?: CallOptions) =>
        (leaf(input) as Effect.Effect<unknown, unknown>).pipe(quiet(options))
      const key = (options?: { input?: unknown }) =>
        queryKeyOf(prefix, tag, options?.input)
      return {
        call: (input: unknown, options?: CallOptions) => {
          const result = leaf(input)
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
        },
        key,
        mutationOptions: ({ context, ...rest }: Record<string, unknown> = {}) =>
          mutationOptions({
            ...rest,
            mutationFn: (input: unknown) =>
              runRpc(
                run(input, { context: context as CallOptions['context'] })
              ),
            mutationKey: [prefix, tag],
          }),
        queryKey: key,
        queryOptions: ({
          context,
          input,
          ...rest
        }: Record<string, unknown> = {}) =>
          queryOptions({
            ...rest,
            queryFn: ({ signal }) =>
              runRpc(
                run(input, { context: context as CallOptions['context'] }),
                { signal }
              ),
            queryKey: queryKeyOf(prefix, tag, input),
          }),
      }
    })
  ) as unknown as RpcQueryClient<T>
