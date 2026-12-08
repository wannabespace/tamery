import { expect, test } from 'bun:test'

import { Cause, Effect, Tracer } from 'effect'

import { withoutMessages } from './tracing'

test('a failed span keeps its error type, never its message', async () => {
  const spans: Tracer.NativeSpan[] = []
  const tracer = withoutMessages(
    Tracer.make({
      span(options) {
        const span = new Tracer.NativeSpan(options)
        spans.push(span)
        return span
      },
    })
  )

  await Effect.runPromiseExit(
    Effect.die(new TypeError('secret row')).pipe(
      Effect.withSpan('work'),
      Effect.provideService(Tracer.Tracer, tracer)
    )
  )

  const status = spans[0]?.status
  if (status?._tag !== 'Ended' || status.exit._tag !== 'Failure') {
    throw new Error('the span did not end in a failure')
  }
  const exported = Cause.prettyErrors(status.exit.cause)
  expect(exported.map(({ name }) => name)).toEqual(['TypeError'])
  expect(
    JSON.stringify(exported.map(({ message, stack }) => [message, stack]))
  ).not.toContain('secret row')
})
