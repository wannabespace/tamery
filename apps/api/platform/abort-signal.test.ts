import { expect, test } from 'bun:test'

import { Effect } from 'effect'

import { withAbortSignal } from './abort-signal'

test.each([
  ['succeeds', Effect.void],
  ['fails', Effect.fail('failed')],
  ['dies', Effect.die('died')],
  ['is interrupted', Effect.interrupt],
])(
  'the signal is live while the work runs and aborts once it %s',
  async (_, end) => {
    const signals: [AbortSignal, boolean][] = []
    await Effect.runPromiseExit(
      withAbortSignal((signal) => {
        signals.push([signal, signal.aborted])
        return end
      })
    )
    expect(
      signals.map(([signal, abortedThen]) => [abortedThen, signal.aborted])
    ).toEqual([[false, true]])
  }
)

test('the work keeps the caller scope, which outlives the signal', async () => {
  const order: string[] = []
  await Effect.runPromise(
    Effect.scoped(
      withAbortSignal((signal) =>
        Effect.addFinalizer(() =>
          Effect.sync(() =>
            order.push(`caller scope closed, aborted ${signal.aborted}`)
          )
        )
      ).pipe(Effect.andThen(Effect.sync(() => order.push('work done'))))
    )
  )
  expect(order).toEqual(['work done', 'caller scope closed, aborted true'])
})
