import type { Client } from '@tamery/shared/rpc-client'
import { runRpc, SilentFailures } from '@tamery/shared/rpc-client'
import type {
  QueryKey,
  UseMutationOptions,
  UseQueryOptions,
} from '@tanstack/react-query'
import { mutationOptions, queryOptions } from '@tanstack/react-query'
import { Effect, pipe, Record, Stream } from 'effect'
import type { Rpc } from 'effect/rpc'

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

type Leaf<F> = F extends (input: infer I, ...rest: never[]) => infer R
  ? R extends Effect.Effect<infer A, infer E, never>
    ? UnaryUtils<I, A, E>
    : R extends Stream.Stream<infer A, unknown, never>
      ? StreamUtils<I, A>
      : never
  : never

export type RpcQueryClient<R extends Rpc.Any> = {
  readonly [Tag in R['_tag']]: Leaf<Client<R>[Tag]>
}

type Call = (
  input: unknown
) => Effect.Effect<unknown, unknown> | Stream.Stream<unknown, unknown>

const quiet = (options?: CallOptions) =>
  options?.context?.silent
    ? Effect.provideService(SilentFailures, true)
    : <A, E, R>(effect: Effect.Effect<A, E, R>) => effect

const queryKeyOf = (prefix: string, tag: string, input: unknown): QueryKey =>
  input === undefined ? [prefix, tag] : [prefix, tag, { input }]

export const rpcQueryUtils = <R extends Rpc.Any>(
  client: Client<R>,
  prefix: string
): RpcQueryClient<R> => {
  // WARN(cast): A call looked up by a runtime tag is untyped; `RpcQueryClient` types each one from the group.
  const calls = client as unknown as Record<string, Call>
  const utils = pipe(
    calls,
    Record.map((leaf, tag) => {
      // WARN(cast): Only a unary call has query and mutation options.
      const run = (input: unknown, options?: CallOptions) =>
        (leaf(input) as Effect.Effect<unknown, unknown>).pipe(quiet(options))
      const key = (options?: { input?: unknown }) =>
        queryKeyOf(prefix, tag, options?.input)
      return {
        call: (input: unknown, options?: CallOptions) => {
          const result = leaf(input)
          return Stream.isStream(result)
            ? Promise.resolve(
                Stream.toAsyncIterable(
                  result.pipe(
                    Stream.provideService(
                      SilentFailures,
                      !!options?.context?.silent
                    )
                  )
                )
              )
            : runRpc(result.pipe(quiet(options)), options)
        },
        key,
        mutationOptions: ({
          context,
          ...rest
        }: { readonly context?: CallOptions['context'] } = {}) =>
          mutationOptions({
            ...rest,
            mutationFn: (input: unknown) => runRpc(run(input, { context })),
            mutationKey: [prefix, tag],
          }),
        queryKey: key,
        queryOptions: ({
          context,
          input,
          ...rest
        }: {
          readonly context?: CallOptions['context']
          readonly input?: unknown
        } = {}) =>
          queryOptions({
            ...rest,
            queryFn: ({ signal }) =>
              runRpc(run(input, { context }), { signal }),
            queryKey: queryKeyOf(prefix, tag, input),
          }),
      }
    })
  )
  // WARN(cast): Each entry implements the `UnaryUtils` or `StreamUtils` its tag maps to.
  return utils as unknown as RpcQueryClient<R>
}
