import type {
  QueryKey,
  UseMutationOptions,
  UseQueryOptions,
} from '@tanstack/react-query'
import { mutationOptions, queryOptions } from '@tanstack/react-query'
import type { Context, ManagedRuntime } from 'effect'
import { Effect } from 'effect'
import type { Rpc, RpcClient, RpcClientError, RpcGroup } from 'effect/rpc'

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

type Utils<Current> =
  RpcClient.RpcClient.Result<
    Current,
    RpcClientError.RpcClientError,
    false,
    false
  > extends Effect.Effect<infer A, infer E, never>
    ? UnaryUtils<Rpc.PayloadConstructor<Current>, A, E>
    : never

export type RpcQueryClient<R extends Rpc.Any> = {
  readonly [Tag in R['_tag']]: Utils<Rpc.ExtractTag<R, Tag>>
}

type Calls<Tag extends string> = Record<
  Tag,
  (input: unknown) => Effect.Effect<unknown, unknown>
>

const queryKeyOf = (prefix: string, tag: string, input: unknown): QueryKey =>
  input === undefined ? [prefix, tag] : [prefix, tag, { input }]

export const rpcQueryUtils = <R extends Rpc.Any, I>(
  group: RpcGroup.RpcGroup<R>,
  client: Context.Key<I, RpcClient.RpcClient<R, RpcClientError.RpcClientError>>,
  runtime: ManagedRuntime.ManagedRuntime<I, unknown>,
  prefix: string
): RpcQueryClient<R> => {
  const utils = Object.fromEntries(
    [...group.requests.values()].map((rpc) => {
      const tag: R['_tag'] = rpc._tag
      // WARN(cast): A call looked up by a runtime tag is untyped; `RpcQueryClient` types each one from the group.
      const call = (input: unknown, options?: CallOptions) =>
        runtime.runPromise(
          Effect.andThen(client, (calls) =>
            (calls as unknown as Calls<R['_tag']>)[tag](input)
          ),
          options
        )
      const key = (options?: { input?: unknown }) =>
        queryKeyOf(prefix, tag, options?.input)
      return [
        tag,
        {
          call,
          key,
          mutationOptions: (options = {}) =>
            mutationOptions({
              ...options,
              mutationFn: (input: unknown) => call(input),
              mutationKey: [prefix, tag],
            }),
          queryKey: key,
          queryOptions: ({
            input,
            ...rest
          }: { readonly input?: unknown } = {}) =>
            queryOptions({
              ...rest,
              queryFn: ({ signal }) => call(input, { signal }),
              queryKey: queryKeyOf(prefix, tag, input),
            }),
        },
      ]
    })
  )
  // WARN(cast): Each entry implements the `UnaryUtils` its tag maps to.
  return utils as unknown as RpcQueryClient<R>
}
