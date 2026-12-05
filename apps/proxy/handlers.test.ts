import { afterEach, beforeEach, expect, mock, spyOn, test } from 'bun:test'

import { queryLayer } from '@tamery/connection/queries/executors'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { Unauthorized } from '@tamery/shared/errors/http'
import type { Context } from 'effect'
import { Effect, Layer, ManagedRuntime } from 'effect'

const PRIVATE_STRING = 'postgres://user:password@10.0.0.5/db'
const UNRESOLVED_STRING = 'postgres://user:password@db.tamery.invalid/db'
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
const { legacyCall } = await import('~/legacy-deprecated')
const { ProxyRpcs } = await import('~/rpcs')
const { proxyHandlers } = await import('./handlers')

const api = await ManagedRuntime.make(ApiClient.layer).runPromise(ApiClient)
const runtime = ManagedRuntime.make(
  proxyHandlers.pipe(
    Layer.provideMerge(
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
      )
    ),
    Layer.provideMerge(queryLayer)
  )
)
const services = await runtime.context()
const execute = await runtime.runPromise(
  ProxyRpcs.accessHandler('ExecuteQuery')
)
const transactionStatus = await runtime.runPromise(
  ProxyRpcs.accessHandler('GetTransactionStatus')
)
const checkShare = await runtime.runPromise(
  ProxyRpcs.accessHandler('CheckShare')
)

const run = <A, E>(
  effect: Effect.Effect<
    A,
    E,
    typeof services extends Context.Context<infer R> ? R : never
  >
) => Effect.runPromise(effect.pipe(Effect.provideContext(services)))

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
      execute(
        {
          dialect: Dialect.Postgres,
          query: 'SELECT 1',
          resourceId: 'resource',
        },
        legacyCall
      )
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

test('a host that does not resolve fails as not found before a driver runs', async () => {
  resolve.mockReturnValueOnce(
    Effect.succeed({ connectionString: UNRESOLVED_STRING, userId: 'user' })
  )
  await expect(
    run(
      execute(
        {
          dialect: Dialect.Postgres,
          query: 'SELECT 1',
          resourceId: 'resource',
        },
        legacyCall
      )
    )
  ).rejects.toMatchObject({
    _tag: 'HostNotFound',
    message: expect.stringContaining('ENOTFOUND'),
  })
})

test('a share on a host that does not resolve is refused as a 400, not a 500', async () => {
  resolve.mockReturnValueOnce(
    Effect.succeed({ connectionString: UNRESOLVED_STRING, userId: 'user' })
  )
  await expect(
    run(
      checkShare(
        {
          columnTypes: [{ id: 'name', type: 'text' }],
          columns: [{ id: 'name', kind: 'text', type: 'text' }],
          dialect: Dialect.Postgres,
          filters: [],
          orderBy: {},
          resourceId: 'resource',
          schema: 'public',
          table: 'users',
        },
        legacyCall
      )
    )
  ).rejects.toMatchObject({
    _tag: 'ShareHostNotFound',
    message: expect.stringContaining('ENOTFOUND'),
  })
})

test('an API that answers with the bare string still needs a session here', async () => {
  resolve.mockReturnValueOnce(Effect.succeed(PRIVATE_STRING))
  await expect(
    run(
      execute(
        {
          dialect: Dialect.Postgres,
          connectionId: 'connection',
          query: 'SELECT 1',
        },
        legacyCall
      )
    )
  ).rejects.toMatchObject({ _tag: 'Unauthorized' })
  expect(getSession).toHaveBeenCalledTimes(1)
})

test('a session the API refuses stops a query by id', async () => {
  resolve.mockReturnValueOnce(Effect.fail(new Unauthorized()))
  await expect(
    run(
      execute(
        {
          dialect: Dialect.Postgres,
          connectionId: 'connection',
          query: 'SELECT 1',
        },
        legacyCall
      )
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
        execute(
          {
            dialect: Dialect.Postgres,
            connectionString: 'postgres://db.example.test/db',
            query: 'SELECT 1',
          },
          legacyCall
        )
      )
    ).rejects.toMatchObject({ _tag: 'Unauthorized' })
    await expect(
      run(
        transactionStatus({ dialect: Dialect.Postgres, txId: 'tx' }, legacyCall)
      )
    ).rejects.toMatchObject({ _tag: 'Unauthorized' })
    expect(resolve).not.toHaveBeenCalled()
  }
)
