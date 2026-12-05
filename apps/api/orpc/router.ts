import type { AnyMiddleware, AnyProcedure } from '@orpc/server'
import { ApiRpcs } from '@tamery/api-contract/rpcs'
import type { Cause, Context as EffectContext, Queue, Schema } from 'effect'
import { Effect, Stream } from 'effect'
import { RpcSchema } from 'effect/rpc'
import type { RpcGroup } from 'effect/rpc'

import { legacyCall, orpc, rateLimitMiddleware } from '~/orpc'
import type { Context } from '~/orpc/context'
import { toORPCError } from '~/orpc/errors'

export const input = Symbol('input')
export const rateLimit = Symbol('rateLimit')

type Step = AnyMiddleware | typeof input | typeof rateLimit

export interface LegacyAdapter<I> {
  readonly fromSuccess?: (output: unknown) => unknown
  readonly input?: Schema.Top
  readonly toPayload?: (input: I) => Effect.Effect<unknown, unknown>
}

interface LegacyRoute extends LegacyAdapter<never> {
  readonly steps: readonly Step[]
  readonly tag: RpcGroup.Rpcs<typeof ApiRpcs>['_tag']
}

interface Routes {
  readonly [key: string]: LegacyRoute | Routes
}

type LegacyRouter<T> = {
  readonly [K in keyof T]: T[K] extends LegacyRoute
    ? AnyProcedure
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

export const route = (
  tag: LegacyRoute['tag'],
  ...steps: Step[]
): LegacyRoute => ({ steps, tag })

const legacyStream = (answer: Answer) =>
  Stream.toAsyncIterableEffect(
    (Stream.isStream(answer)
      ? answer
      : Stream.unwrap(
          answer.pipe(
            Effect.map((queue) =>
              // WARN(cast): A stream rpc whose handler is an effect answers a \`Dequeue\` ended by \`Cause.Done\`.
              Stream.fromQueue(queue as Queue.Dequeue<unknown, Cause.Done>)
            )
          )
        )
    ).pipe(Stream.mapError((failure) => toORPCError(failure) ?? failure))
  )

const procedure = ({
  fromSuccess,
  input: schema,
  steps,
  tag,
  toPayload,
}: LegacyRoute) => {
  // oxlint-disable-next-line typescript/no-non-null-assertion -- every tag in the table is typed as an ApiRpcs tag
  const rpc = ApiRpcs.requests.get(tag)!
  let builder: Builder = orpc
  for (const step of steps) {
    builder =
      step === input
        ? builder.input(schema ?? rpc.payloadSchema)
        : builder.use(step === rateLimit ? rateLimitMiddleware(rpc) : step)
  }
  const takesInput = steps.includes(input)
  const streams = RpcSchema.isStreamSchema(rpc.successSchema)
  const decode = toPayload ?? Effect.succeed
  return builder.effect(function* legacyHandler({ input: received }) {
    // WARN(cast): One handler serves every tag, and \`received\` was decoded by this route's own input schema.
    const handler = yield* ApiRpcs.accessHandler(tag) as Effect.Effect<
      Handler,
      never,
      Services
    >
    const payload = takesInput ? yield* decode(received as never) : undefined
    const answer = handler(payload, legacyCall)
    if (streams || Stream.isStream(answer)) {
      return yield* legacyStream(answer)
    }
    const output = yield* answer
    return fromSuccess ? fromSuccess(output) : output
  })
}

const isRoute = (node: LegacyRoute | Routes): node is LegacyRoute =>
  typeof node.tag === 'string'

export const legacyRouter = <const T extends Routes>(
  routes: T
): LegacyRouter<T> =>
  Object.fromEntries(
    Object.entries(routes).map(([key, node]) => [
      key,
      isRoute(node) ? procedure(node) : legacyRouter(node),
    ])
  ) as LegacyRouter<T>
