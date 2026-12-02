import { expect, test } from 'bun:test'

import { Context, Effect, Option, Tracer } from 'effect'

import { procedureSpan, traceHeaders } from './tracing'

const traceId = '4bf92f3577b34da6a3ce929d0e0e4736'

test('a procedure span continues the caller’s trace and parents the handler’s spans', async () => {
  const headers = new Headers({
    traceparent: `00-${traceId}-00f067aa0ba902b7-01`,
  })
  const seen = await Effect.runPromise(
    procedureSpan(['shares', 'resolve'], headers, (span) =>
      Effect.runPromiseWith(
        Context.add(Context.empty(), Tracer.ParentSpan, span)
      )(
        Effect.gen(function* handler() {
          return {
            child: yield* Effect.currentSpan,
            sent: yield* traceHeaders,
            span,
          }
        }).pipe(Effect.withSpan('handler'))
      )
    )
  )

  expect(seen.span.name).toBe('rpc shares.resolve')
  expect(Option.getOrThrow(seen.span.parent).spanId).toBe('00f067aa0ba902b7')
  expect(Option.getOrThrow(seen.child.parent).spanId).toBe(seen.span.spanId)
  expect(seen.sent.traceparent).toContain(traceId)
})

test('a procedure’s failure passes through the span unchanged', async () => {
  const error = new Error('boom')

  await expect(
    Effect.runPromise(
      procedureSpan(['x'], new Headers(), () => Promise.reject(error))
    )
  ).rejects.toBe(error)
})
