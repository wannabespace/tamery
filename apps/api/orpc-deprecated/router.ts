import type { Schema as ORPCSchema } from '@orpc/contract'
import type { AnyMiddleware, AnyProcedure, Procedure } from '@orpc/server'
import { toORPCError } from '@tamery/api-contract/legacy-errors-deprecated'
import { ApiRpcs } from '@tamery/api-contract/rpcs'
import type { Cause, Context as EffectContext, Queue, Schema } from 'effect'
import { Array as Arr, Effect, Stream } from 'effect'
import { RpcSchema } from 'effect/rpc'
import type { Rpc, RpcGroup } from 'effect/rpc'

import { legacyCall, orpc, rateLimitMiddleware } from '~/orpc-deprecated'
import type { Context } from '~/orpc-deprecated/context'

export const input = Symbol('input')
export const rateLimit = Symbol('rateLimit')

type Step = AnyMiddleware | typeof input | typeof rateLimit

type Rpcs = RpcGroup.Rpcs<typeof ApiRpcs>

type Tag = Rpcs['_tag']

type RpcOf<T extends Tag> = Extract<Rpcs, { readonly _tag: T }>

export interface LegacyRoute<T extends Tag, I extends boolean> {
  readonly fromSuccess?: (output: Rpc.Success<RpcOf<T>>) => unknown
  readonly input?: Schema.Top
  readonly steps: readonly Step[]
  readonly tag: T
  readonly takesInput: I
  readonly toPayload?: (
    input: never
  ) => Effect.Effect<Rpc.Payload<RpcOf<T>>, unknown>
}

export interface AnyRoute {
  readonly fromSuccess?: (output: never) => unknown
  readonly input?: Schema.Top
  readonly steps: readonly Step[]
  readonly tag: Tag
  readonly takesInput: boolean
  readonly toPayload?: (input: never) => Effect.Effect<unknown, unknown>
}

interface Routes {
  readonly [key: string]: AnyRoute | Routes
}

type ClientInput<R> = R extends { readonly input: Schema.Top }
  ? R['input']['Encoded']
  : R extends LegacyRoute<infer T, true>
    ? RpcOf<T>['payloadSchema']['Encoded']
    : unknown

type ClientOutput<R> = R extends {
  readonly fromSuccess: (output: never) => infer O
}
  ? O
  : R extends LegacyRoute<infer T, boolean>
    ? [Rpc.SuccessChunk<RpcOf<T>>] extends [never]
      ? Rpc.Success<RpcOf<T>>
      : AsyncIteratorObject<Rpc.SuccessChunk<RpcOf<T>>>
    : never

type LegacyRouter<T> = {
  readonly [K in keyof T]: T[K] extends AnyRoute
    ? Procedure<
        Context,
        Context,
        ORPCSchema<ClientInput<T[K]>, unknown>,
        ORPCSchema<ClientOutput<T[K]>>,
        Record<never, never>
      >
    : LegacyRouter<T[K]>
}

type Services =
  Context['effect/context'] extends EffectContext.Context<infer S> ? S : never

type Answer = Effect.Effect<unknown, unknown> | Stream.Stream<unknown, unknown>

type Handler = (payload: unknown, options: typeof legacyCall) => Answer

interface Builder {
  readonly effect: (
    handler: (options: {
      input: unknown
    }) => Generator<Effect.Effect<unknown, unknown, Services>, unknown>
  ) => AnyProcedure
  readonly input: (schema: Schema.Top) => Builder
  readonly use: (middleware: AnyMiddleware) => Builder
}

// WARN(cast): `ApiRpcs.requests` holds exactly one rpc per tag of the group.
const rpcs = Object.fromEntries(ApiRpcs.requests) as {
  readonly [T in Tag]: RpcOf<T>
}

export const route = <T extends Tag, const S extends readonly Step[]>(
  tag: T,
  ...steps: S
): LegacyRoute<T, typeof input extends S[number] ? true : false> => ({
  steps,
  tag,
  // WARN(cast): `includes` answers a plain boolean; the tuple type of `steps` already decides which one.
  takesInput: steps.includes(input) as typeof input extends S[number]
    ? true
    : false,
})

export const adapt = <T extends Tag, I extends Schema.Top>(
  legacy: LegacyRoute<T, true>,
  schema: I,
  toPayload: (input: I['Type']) => Effect.Effect<Rpc.Payload<RpcOf<T>>, unknown>
) => ({ ...legacy, input: schema, toPayload })

// WARN(engine): oRPC streams only an object with `next` and `Symbol.asyncIterator`; a generator would queue a leaving client's `return()` behind a read.
const iterate = <A>(iterable: AsyncIterable<A>) => {
  const iterator = iterable[Symbol.asyncIterator]()
  return Object.assign(iterator, { [Symbol.asyncIterator]: () => iterator })
}

const legacyStream = (answer: Answer) =>
  Stream.toAsyncIterableEffect(
    (Stream.isStream(answer)
      ? answer
      : Stream.unwrap(
          answer.pipe(
            Effect.map((queue) =>
              // WARN(cast): A stream rpc whose handler is an effect answers a `Dequeue` ended by `Cause.Done`.
              Stream.fromQueue(queue as Queue.Dequeue<unknown, Cause.Done>)
            )
          )
        )
    ).pipe(Stream.mapError((failure) => toORPCError(failure) ?? failure))
  ).pipe(Effect.map(iterate))

const procedure = ({
  fromSuccess,
  input: schema,
  steps,
  tag,
  takesInput,
  toPayload,
}: AnyRoute) => {
  const rpc = rpcs[tag]
  const start: Builder = orpc
  const builder = Arr.reduce(steps, start, (built, step) =>
    step === input
      ? built.input(schema ?? rpc.payloadSchema)
      : built.use(step === rateLimit ? rateLimitMiddleware(rpc) : step)
  )
  const streams = RpcSchema.isStreamSchema(rpc.successSchema)
  return builder.effect(function* legacyHandler({ input: received }) {
    // WARN(cast): One handler serves every tag; `received` was decoded by the `input` that `adapt` paired with `toPayload`, and `output` is this tag's success.
    const handler = yield* ApiRpcs.accessHandler(tag) as Effect.Effect<
      Handler,
      never,
      Services
    >
    const payload = takesInput
      ? yield* toPayload
          ? toPayload(received as never)
          : Effect.succeed(received)
      : undefined
    const answer = handler(payload, legacyCall)
    if (streams || Stream.isStream(answer)) {
      return yield* legacyStream(answer)
    }
    const output = yield* answer
    return fromSuccess ? fromSuccess(output as never) : output
  })
}

const isRoute = (node: AnyRoute | Routes): node is AnyRoute =>
  typeof node.tag === 'string'

export const legacyRouter = <const T extends Routes>(
  routes: T
): LegacyRouter<T> =>
  // WARN(cast): `Object.fromEntries` loses the keys; each route's types come from its contract.
  Object.fromEntries(
    Object.entries(routes).map(([key, node]) => [
      key,
      isRoute(node) ? procedure(node) : legacyRouter(node),
    ])
  ) as LegacyRouter<T>
