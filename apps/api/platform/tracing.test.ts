import { expect, test } from 'bun:test'

import { Cause, Effect, Tracer } from 'effect'

import { withSanitizedFailures } from './tracing'

test('a failed span exports its failure sanitized', async () => {
  const spans: Tracer.NativeSpan[] = []
  const tracer = withSanitizedFailures(
    Tracer.make({
      span(options) {
        const span = new Tracer.NativeSpan(options)
        spans.push(span)
        return span
      },
    })
  )

  await Effect.runPromiseExit(
    Effect.die(new TypeError('connect postgres://admin:hunter2@db/app')).pipe(
      Effect.withSpan('work'),
      Effect.provideService(Tracer.Tracer, tracer)
    )
  )

  const status = spans[0]?.status
  if (status?._tag !== 'Ended' || status.exit._tag !== 'Failure') {
    throw new Error('the span did not end in a failure')
  }
  const exported = Cause.prettyErrors(status.exit.cause)
  expect(exported.map(({ message }) => message)).toEqual([
    'connect postgres://admin:[REDACTED]@db/app',
  ])
  expect(
    JSON.stringify(exported.map(({ message, stack }) => [message, stack]))
  ).not.toContain('hunter2')
})
