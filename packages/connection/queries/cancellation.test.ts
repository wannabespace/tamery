import { expect, test } from 'bun:test'

import { Dialect } from '@tamery/shared/enums/connection-type'
import { Cause, Effect, ManagedRuntime } from 'effect'

import { isDriverError } from '../errors/errors'
import { toDriverError } from '../errors/to-driver-error'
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

test('a failed cancel leaves the query running, registered and cancellable again', async () => {
  const queries = await runtime.runPromise(RunningQueries)
  const first = Promise.withResolvers<string>()
  let attempts = 0
  const target = { connectionString: 'postgres://x', queryId: 'q2' }
  const cancel = Effect.suspend(() => {
    attempts += 1
    return attempts === 1
      ? Effect.fail(toDriverError(Dialect.Postgres, new Error('no slot')))
      : Effect.sync(() => first.reject(new Error('cancelled')))
  })

  const running = runtime.runPromise(
    queries.run(Dialect.Postgres, { ...target, cancel }, () => first.promise)
  )
  await expect(runtime.runPromise(queries.cancel(target))).rejects.toThrow(
    'no slot'
  )
  await expect(
    runtime.runPromise(
      queries.run(Dialect.Postgres, { ...target, cancel }, () =>
        Promise.resolve('second')
      )
    )
  ).rejects.toMatchObject({ message: 'This query is already running.' })

  await runtime.runPromise(queries.cancel(target))
  expect(attempts).toBe(2)
  await expect(running).rejects.toThrow('cancelled')
})

test('a driver that throws before returning its promise fails as a driver error', async () => {
  const queries = await runtime.runPromise(RunningQueries)
  const exit = await runtime.runPromiseExit(
    queries.run(
      Dialect.MongoDB,
      { cancel: Effect.void, connectionString: 'mongodb://x' },
      () => {
        throw new Error('invalid database name')
      }
    )
  )

  expect(
    exit._tag === 'Failure' &&
      Cause.hasFails(exit.cause) &&
      isDriverError(Cause.squash(exit.cause))
  ).toBe(true)
})

test('an interrupted run never cancels a later run of the same id', async () => {
  const queries = await runtime.runPromise(RunningQueries)
  const target = { connectionString: 'postgres://x', queryId: 'q3' }
  const first = Promise.withResolvers<string>()
  const controller = new AbortController()
  const running = runtime
    .runPromise(
      queries.run(
        Dialect.Postgres,
        { ...target, cancel: Effect.void },
        () => first.promise
      ),
      { signal: controller.signal }
    )
    .catch(() => 'aborted')
  await runtime.runPromise(queries.cancel(target))

  const second = Promise.withResolvers<string>()
  let secondCancelled = false
  const next = runtime.runPromise(
    queries.run(
      Dialect.Postgres,
      {
        ...target,
        cancel: Effect.sync(() => {
          secondCancelled = true
        }),
      },
      () => second.promise
    )
  )
  controller.abort()
  first.resolve('first')
  await running

  expect(secondCancelled).toBe(false)
  second.resolve('second')
  expect(await next).toBe('second')
})
