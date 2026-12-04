import type {
  QueryKey,
  UseMutationOptions,
  UseQueryOptions,
} from '@tanstack/react-query'
import { mutationOptions, queryOptions } from '@tanstack/react-query'
import { Effect, pipe, Record, Stream } from 'effect'
import type { Rpc, RpcClient, RpcClientError } from 'effect/rpc'

interface CallOptions {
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
    >
  ) => UseMutationOptions<A, E, I, TOnMutateResult>
  queryKey: (
    ...args: undefined extends I ? [] : [options: { readonly input: I }]
  ) => QueryKey
  queryOptions: <TData = A>(
    ...args: undefined extends I
      ? [
          options?: Omit<UseQueryOptions<A, E, TData>, 'queryFn' | 'queryKey'> &
            Input<I>,
        ]
      : [
          options: Omit<UseQueryOptions<A, E, TData>, 'queryFn' | 'queryKey'> &
            Input<I>,
        ]
  ) => ReturnType<typeof queryOptions<A, E, TData>>
}

interface StreamUtils<I, A> {
  call: (
    ...args: [...OptionalInput<I>, options?: CallOptions]
  ) => Promise<AsyncIterable<A>>
}

type Utils<Current> =
  RpcClient.RpcClient.Result<
    Current,
    RpcClientError.RpcClientError,
    false,
    false
  > extends infer R
    ? R extends Effect.Effect<infer A, infer E, never>
      ? UnaryUtils<Rpc.PayloadConstructor<Current>, A, E>
      : R extends Stream.Stream<infer A, unknown, never>
        ? StreamUtils<Rpc.PayloadConstructor<Current>, A>
        : never
    : never

export type RpcQueryClient<R extends Rpc.Any> = {
  readonly [Tag in R['_tag']]: Utils<Rpc.ExtractTag<R, Tag>>
}

type Call = (
  input: unknown
) => Effect.Effect<unknown, unknown> | Stream.Stream<unknown, unknown>

const queryKeyOf = (prefix: string, tag: string, input: unknown): QueryKey =>
  input === undefined ? [prefix, tag] : [prefix, tag, { input }]

export const rpcQueryUtils = <R extends Rpc.Any>(
  client: RpcClient.RpcClient<R, RpcClientError.RpcClientError>,
  prefix: string
): RpcQueryClient<R> => {
  // WARN(cast): A call looked up by a runtime tag is untyped; `RpcQueryClient` types each one from the group.
  const calls = client as unknown as Record<string, Call>
  const utils = pipe(
    calls,
    Record.map((leaf, tag) => {
      // WARN(cast): Only a unary call has query and mutation options.
      const run = (input: unknown, options?: CallOptions) =>
        Effect.runPromise(
          leaf(input) as Effect.Effect<unknown, unknown>,
          options
        )
      const key = (options?: { input?: unknown }) =>
        queryKeyOf(prefix, tag, options?.input)
      return {
        call: (input: unknown, options?: CallOptions) => {
          const result = leaf(input)
          return Stream.isStream(result)
            ? Promise.resolve(Stream.toAsyncIterable(result))
            : Effect.runPromise(result, options)
        },
        key,
        mutationOptions: (options = {}) =>
          mutationOptions({
            ...options,
            mutationFn: (input: unknown) => run(input),
            mutationKey: [prefix, tag],
          }),
        queryKey: key,
        queryOptions: ({ input, ...rest }: { readonly input?: unknown } = {}) =>
          queryOptions({
            ...rest,
            queryFn: ({ signal }) => run(input, { signal }),
            queryKey: queryKeyOf(prefix, tag, input),
          }),
      }
    })
  )
  // WARN(cast): Each entry implements the `UnaryUtils` or `StreamUtils` its tag maps to.
  return utils as unknown as RpcQueryClient<R>
}
