import { expect, test } from 'bun:test'

import { Dialect } from '@tamery/shared/enums/connection-type'
import { Effect, ManagedRuntime } from 'effect'

import { RunningQueries } from './cancellation'

const runtime = ManagedRuntime.make(RunningQueries.layer)

test('a second run of a running query id is refused and the first stays cancellable', async () => {
  const queries = await runtime.runPromise(RunningQueries)
  const first = Promise.withResolvers<string>()
  let cancelled = 0
  const target = { connectionString: 'postgres://x', queryId: 'q1' }
  const cancel = Effect.sync(() => {
    cancelled += 1
    first.reject(new Error('canceling statement due to user request'))
  })

  const running = runtime.runPromise(
    queries.run(Dialect.Postgres, { ...target, cancel }, () => first.promise)
  )
  let startedAgain = false
  await expect(
    runtime.runPromise(
      queries.run(Dialect.Postgres, { ...target, cancel }, () => {
        startedAgain = true
        return Promise.resolve('second')
      })
    )
  ).rejects.toMatchObject({ message: 'This query is already running.' })
  expect(startedAgain).toBe(false)

  await runtime.runPromise(queries.cancel(target))
  expect(cancelled).toBe(1)
  await expect(running).rejects.toMatchObject({
    message: 'canceling statement due to user request',
  })
})
