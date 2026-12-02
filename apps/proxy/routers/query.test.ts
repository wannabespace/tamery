import { afterEach, beforeEach, expect, mock, spyOn, test } from 'bun:test'

import { queryLayer } from '@tamery/connection/queries/executors'
import { Unauthorized } from '@tamery/shared/errors/http'
import { runRpc } from '@tamery/shared/rpc-client'
import type { Context } from 'effect'
import { Effect, Layer, ManagedRuntime } from 'effect'

const PRIVATE_STRING = 'postgres://user:password@10.0.0.5/db'
const resolve = mock(
  (
    _input: unknown
  ): Effect.Effect<
    string | { connectionString: string; userId: string },
    Unauthorized
  > => Effect.succeed({ connectionString: PRIVATE_STRING, userId: 'user' })
)
mock.module('~/env', () => ({
  env: { API_URL: 'https://api.test' },
  nodeEnv: 'test',
}))
const { ApiClient } = await import('~/api-client')
const { RequestInfo } = await import('~/rpc/context')
const { ShareRows } = await import('~/share-rows')
const { query } = await import('./query')

const api = await ManagedRuntime.make(ApiClient.layer).runPromise(ApiClient)
const services = await ManagedRuntime.make(
  Layer.mergeAll(
    Layer.succeed(ApiClient, {
      ...api,
      resolveConnectionString: (_credentials, input) => resolve(input),
    }),
    ShareRows.layer,
    Layer.succeed(RequestInfo, {
      clientIp: null,
      headers: new Headers(),
      log: mock(),
    })
  ).pipe(Layer.provideMerge(queryLayer))
).context()

const run = <A, E>(
  effect: Effect.Effect<
    A,
    E,
    typeof services extends Context.Context<infer R> ? R : never
  >
) => runRpc(effect.pipe(Effect.provideContext(services)))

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
    run(
      query['query.postgres.execute']({
        query: 'SELECT 1',
        resourceId: 'resource',
      })
    )
  ).rejects.toMatchObject({
    _tag: 'PrivateHost',
    message: expect.stringContaining('only public hosts'),
  })
  expect(resolve).toHaveBeenCalledTimes(1)
  expect(resolve).toHaveBeenCalledWith({
    resourceId: 'resource',
    withUserId: true,
  })
  expect(getSession).not.toHaveBeenCalled()
})

test('an API that answers with the bare string still needs a session here', async () => {
  resolve.mockReturnValueOnce(Effect.succeed(PRIVATE_STRING))
  await expect(
    run(
      query['query.postgres.execute']({
        connectionId: 'connection',
        query: 'SELECT 1',
      })
    )
  ).rejects.toMatchObject({ _tag: 'Unauthorized' })
  expect(getSession).toHaveBeenCalledTimes(1)
})

test('a session the API refuses stops a query by id', async () => {
  resolve.mockReturnValueOnce(Effect.fail(new Unauthorized()))
  await expect(
    run(
      query['query.postgres.execute']({
        connectionId: 'connection',
        query: 'SELECT 1',
      })
    )
  ).rejects.toMatchObject({ _tag: 'Unauthorized' })
})

test.each([
  ['no session', () => Response.json(null)],
  ['a revoked session', () => new Response(null, { status: 401 })],
])(
  'with %s, a raw string and a transaction are refused before they run',
  async (_name, answer) => {
    getSession.mockResolvedValueOnce(answer()).mockResolvedValueOnce(answer())
    await expect(
      run(
        query['query.postgres.execute']({
          connectionString: 'postgres://db.example.test/db',
          query: 'SELECT 1',
        })
      )
    ).rejects.toMatchObject({ _tag: 'Unauthorized' })
    await expect(
      run(query['query.postgres.transactionStatus']({ txId: 'tx' }))
    ).rejects.toMatchObject({ _tag: 'Unauthorized' })
    expect(resolve).not.toHaveBeenCalled()
  }
)
