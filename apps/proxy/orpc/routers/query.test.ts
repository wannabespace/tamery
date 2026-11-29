import { afterEach, beforeEach, expect, mock, spyOn, test } from 'bun:test'

import { call, ORPCError } from '@orpc/server'
import { queryLayer } from '@tamery/connection/queries/executors'
import { SESSION_NOT_FOUND_MESSAGE } from '@tamery/shared/constants'
import { noop } from '@tamery/shared/utils'
import { Effect, Layer, ManagedRuntime } from 'effect'

const PRIVATE_STRING = 'postgres://user:password@10.0.0.5/db'
const resolve = mock(
  (
    _input: unknown
  ): Promise<string | { connectionString: string; userId: string }> =>
    Promise.resolve({ connectionString: PRIVATE_STRING, userId: 'user' })
)
mock.module('~/env', () => ({
  env: { API_URL: 'https://api.test' },
  nodeEnv: 'test',
}))
const { ApiClient } = await import('~/api-client')
const { ShareRows } = await import('~/share-rows')
const { mapTaggedErrors } = await import('../errors')
const { query } = await import('./query')

const api = await ManagedRuntime.make(ApiClient.layer).runPromise(ApiClient)
const services = await ManagedRuntime.make(
  Layer.mergeAll(
    Layer.succeed(ApiClient, {
      ...api,
      resolveConnectionString: (_credentials, input) =>
        Effect.promise(() => resolve(input)),
    }),
    ShareRows.layer
  ).pipe(Layer.provideMerge(queryLayer))
).context()

const context = {
  addLogData: noop,
  'effect/context': services,
  'effect/wrap': mapTaggedErrors,
  headers: new Headers(),
  request: new Request('https://proxy.tamery.test'),
  setHeader: noop,
  userAgent: null,
}

let getSession = spyOn(globalThis, 'fetch')
beforeEach(() => {
  resolve.mockClear()
  getSession = spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(null))
})
afterEach(() => {
  getSession.mockRestore()
})

test('a string resolved by id costs one API call and is held to public hosts too', async () => {
  await expect(
    call(
      query.postgres.execute,
      { query: 'SELECT 1', resourceId: 'resource' },
      { context }
    )
  ).rejects.toThrow('only public hosts')
  expect(resolve).toHaveBeenCalledTimes(1)
  expect(resolve).toHaveBeenCalledWith({
    resourceId: 'resource',
    withUserId: true,
  })
  expect(getSession).not.toHaveBeenCalled()
})

test('an API that answers with the bare string still needs a session here', async () => {
  resolve.mockResolvedValueOnce(PRIVATE_STRING)
  await expect(
    call(
      query.postgres.execute,
      { connectionId: 'connection', query: 'SELECT 1' },
      { context }
    )
  ).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
  expect(getSession).toHaveBeenCalledTimes(1)
})

test('a session the API refuses stops a query by id', async () => {
  resolve.mockRejectedValueOnce(
    new ORPCError('UNAUTHORIZED', { message: SESSION_NOT_FOUND_MESSAGE })
  )
  await expect(
    call(
      query.postgres.execute,
      { connectionId: 'connection', query: 'SELECT 1' },
      { context }
    )
  ).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
})

test.each([
  ['no session', () => Response.json(null)],
  ['a revoked session', () => new Response(null, { status: 401 })],
])(
  'with %s, a raw string and a transaction are refused before they run',
  async (_name, answer) => {
    getSession.mockResolvedValueOnce(answer()).mockResolvedValueOnce(answer())
    await expect(
      call(
        query.postgres.execute,
        {
          connectionString: 'postgres://db.example.test/db',
          query: 'SELECT 1',
        },
        { context }
      )
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
    await expect(
      call(query.postgres.transactionStatus, { txId: 'tx' }, { context })
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
    expect(resolve).not.toHaveBeenCalled()
  }
)
