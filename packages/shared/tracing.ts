import { ORPCError } from '@orpc/client'
import {
  Cause,
  Clock,
  Context,
  Data,
  Effect,
  Exit,
  Layer,
  Option,
  Tracer,
} from 'effect'
import type { ManagedRuntime } from 'effect'
import { FetchHttpClient, Headers, HttpTraceContext } from 'effect/http'
import { OtlpSerialization, OtlpTracer } from 'effect/observability'

import { ERROR_STATUS } from './orpc-error'

// WARN(engine): Exports only when OTEL_TRACES_EXPORTER includes `otlp` and an OTLP endpoint is set.
export const tracerLayer = (serviceName: string) =>
  OtlpTracer.layerFromConfig({ resource: { serviceName } }).pipe(
    Layer.provide([FetchHttpClient.layer, OtlpSerialization.layerJson])
  )

class ProcedureFailed extends Data.TaggedError('ProcedureFailed')<{
  readonly message: string
}> {}

interface ProcedureCallOptions {
  readonly context: {
    readonly 'effect/context': Context.Context<never>
    readonly headers: globalThis.Headers
  }
  readonly path: readonly string[]
  readonly signal?: AbortSignal | undefined
}

// WARN(security): The exporter sends a failed span's message, stack and cause chain, which carry bound values and passwords: a span ends with a code only.
const spanExit = (
  exit: Exit.Exit<unknown, unknown>,
  span: Tracer.Span,
  signal: AbortSignal | undefined
) => {
  if (Exit.isSuccess(exit)) {
    return exit
  }
  if (signal?.aborted) {
    return Exit.interrupt()
  }
  const error = Cause.squash(exit.cause)
  span.attribute(
    'error.type',
    error instanceof Error ? error.constructor.name : typeof error
  )
  if (!(error instanceof ORPCError)) {
    return Exit.fail(new ProcedureFailed({ message: 'INTERNAL_SERVER_ERROR' }))
  }
  span.attribute('rpc.orpc.error_code', error.code)
  return (ERROR_STATUS[error.code] ?? 400) < 500
    ? Exit.void
    : Exit.fail(new ProcedureFailed({ message: error.code }))
}

export const procedureSpan =
  <R, E>(
    runtime: ManagedRuntime.ManagedRuntime<R, E>,
    trustsCaller: (headers: globalThis.Headers) => boolean
  ) =>
  <O extends ProcedureCallOptions>(
    options: O & { next: (options?: O) => Promise<unknown> }
  ) =>
    runtime.runPromise(
      Effect.gen(function* traceProcedure() {
        const method = options.path.join('.')
        // WARN(security): A client's traceparent could hide its calls (sampled=0) or join another trace, so only a trusted caller's becomes the parent.
        const parent = trustsCaller(options.context.headers)
          ? Option.getOrUndefined(
              HttpTraceContext.fromHeaders(
                Headers.fromInput(options.context.headers)
              )
            )
          : undefined
        const span = yield* Effect.makeSpan(`rpc ${method}`, {
          attributes: { 'rpc.method': method, 'rpc.system': 'orpc' },
          kind: 'server',
          parent,
          root: !parent,
        })
        const exit = yield* Effect.exit(
          Effect.tryPromise({
            catch: (error) => error,
            try: () =>
              options.next({
                ...options,
                context: {
                  ...options.context,
                  'effect/context': Context.add(
                    options.context['effect/context'],
                    Tracer.ParentSpan,
                    span
                  ),
                },
              }),
          })
        )
        span.end(
          yield* Clock.currentTimeNanos,
          spanExit(exit, span, options.signal)
        )
        return yield* exit
      })
    )

export const traceHeaders = Effect.currentSpan.pipe(
  Effect.map(HttpTraceContext.toHeaders),
  Effect.orElseSucceed(() => Headers.empty)
)
