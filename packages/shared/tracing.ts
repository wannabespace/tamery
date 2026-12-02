import { Effect, Layer, Option } from 'effect'
import type { Tracer } from 'effect'
import { FetchHttpClient, Headers, HttpTraceContext } from 'effect/http'
import { OtlpSerialization, OtlpTracer } from 'effect/observability'

// WARN(engine): Exports only when OTEL_TRACES_EXPORTER includes `otlp` and an OTLP endpoint is set.
export const tracerLayer = (serviceName: string) =>
  OtlpTracer.layerFromConfig({ resource: { serviceName } }).pipe(
    Layer.provide([FetchHttpClient.layer, OtlpSerialization.layerJson])
  )

export const procedureSpan = <A>(
  path: readonly string[],
  headers: globalThis.Headers,
  call: (span: Tracer.Span) => Promise<A>
) =>
  Effect.currentSpan.pipe(
    Effect.orDie,
    Effect.flatMap((span) =>
      Effect.tryPromise({ catch: (error) => error, try: () => call(span) })
    ),
    Effect.withSpan(`rpc ${path.join('.')}`, {
      attributes: { 'rpc.method': path.join('.'), 'rpc.system': 'orpc' },
      kind: 'server',
      parent: Option.getOrUndefined(
        HttpTraceContext.fromHeaders(Headers.fromInput(headers))
      ),
    })
  )

export const traceHeaders = Effect.currentSpan.pipe(
  Effect.map(HttpTraceContext.toHeaders),
  Effect.orElseSucceed(() => Headers.empty)
)
