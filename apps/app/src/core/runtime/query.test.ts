import { expect, mock, test } from 'bun:test'

import { Dialect } from '@tamery/shared/enums/connection-type'
import { type } from 'arktype'
import { Effect, Fiber, Layer, ManagedRuntime } from 'effect'

import type { ConnectionResource } from '~/core/connection/sync'

mock.module('~/core/collections', () => ({
  getCollections: () => ({ connectionsCollection: { get: () => null } }),
}))
mock.module('~/lib/runtime', () => ({
  runtime: ManagedRuntime.make(Layer.empty),
}))
mock.module('./dialects', () => ({
  dialects: new Proxy({}, { get: () => (options: object) => options }),
}))

const { connectionResourceToQueryParams, createQuery, reconnecting } =
  await import('./query')
const { runtime } = await import('~/lib/runtime')

const failOnce = () => {
  const run = mock()
    .mockRejectedValueOnce(new Error('fetch failed'))
    .mockResolvedValue(1)
  return { query: new Proxy({}, { get: () => run }) as never, run }
}

const params = {
  connectionString: 'libsql://db.acme.io',
  dialect: Dialect.SQLite,
}

test('retries a read that failed with a bare fetch failure', async () => {
  const { query, run } = failOnce()

  expect(
    await Effect.runPromise(
      createQuery({ query, type: type('number') }).run(params)
    )
  ).toBe(1)
  expect(run).toHaveBeenCalledTimes(2)
})

test('never retries a write that failed with a bare fetch failure', async () => {
  const { query, run } = failOnce()

  await expect(
    Effect.runPromise(createQuery({ query }).run(params))
  ).rejects.toThrow('fetch failed')
  expect(run).toHaveBeenCalledTimes(1)
})

test('an interrupted run returns only once its statement has stopped', async () => {
  let stopped = false
  const run = ({ signal }: { signal: AbortSignal }) => {
    const { promise, resolve } = Promise.withResolvers()
    signal.addEventListener('abort', async () => {
      await Bun.sleep(10)
      stopped = true
      resolve(null)
    })
    return promise
  }
  const fiber = Effect.runFork(
    createQuery({ query: new Proxy({}, { get: () => run }) as never }).run(
      params
    )
  )
  await Bun.sleep(1)
  await Effect.runPromise(Fiber.interrupt(fiber))
  expect(stopped).toBe(true)
})

test('a cancelled waiter leaves the reconnecting run its slot', async () => {
  const { query } = failOnce()
  const first = Effect.runPromise(
    createQuery({ query, type: type('number') }).run(params)
  )
  while (!reconnecting.get()[params.connectionString]) {
    // oxlint-disable-next-line no-await-in-loop -- polling the store
    await Bun.sleep(1)
  }
  const waiter = Effect.runFork(
    createQuery({ query, type: type('number') }).run(params)
  )
  await Bun.sleep(1)
  await Effect.runPromise(Fiber.interrupt(waiter))
  expect(reconnecting.get()[params.connectionString]).toBeDefined()
  expect(await first).toBe(1)
})

test('a resource run fails with the same error when the connection is missing', async () => {
  const { query, run } = failOnce()
  const connectionResource = {
    connectionId: 'gone',
    id: 'resource-1',
    name: 'app',
  } as ConnectionResource
  const expected = await runtime.runPromise(
    Effect.flip(connectionResourceToQueryParams(connectionResource))
  )

  await expect(
    runtime.runPromise(createQuery({ query }).runOn(connectionResource))
  ).rejects.toThrow(expected.message)
  expect(run).not.toHaveBeenCalled()
})
