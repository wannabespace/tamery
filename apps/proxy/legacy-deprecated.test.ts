import { expect, mock, spyOn, test } from 'bun:test'

import { queryLayer } from '@tamery/connection/queries/executors'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { ShareLocked, WrongSharePassword } from '@tamery/shared/errors/shares'
import { Effect, Layer, ManagedRuntime } from 'effect'

const unresolvedId = '0195b1a8-7c2e-7000-8000-000000000003'

mock.module('~/env', () => ({
  env: { API_URL: 'https://api.test' },
  nodeEnv: 'test',
}))
const { ApiClient } = await import('~/api-client')
const { ShareRows } = await import('~/share-rows')
const { proxyHandlers } = await import('./handlers')
const { handleLegacyRpc } = await import('./legacy-deprecated')

const api = await ManagedRuntime.make(ApiClient.layer).runPromise(ApiClient)
const handlers = await ManagedRuntime.make(
  proxyHandlers.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        Layer.succeed(ApiClient, {
          ...api,
          resolveShare: (input) =>
            input.unlock
              ? Effect.fail(new WrongSharePassword())
              : Effect.fail(new ShareLocked()),
          resolveConnectionString: (_, input) =>
            Effect.succeed({
              connectionString:
                'resourceId' in input && input.resourceId === unresolvedId
                  ? 'postgresql://me@db.tamery.invalid:5432/app'
                  : 'postgresql://me@127.0.0.1:5432/app',
              userId: 'user-1',
            }),
        }),
        ShareRows.layer
      )
    ),
    Layer.provideMerge(queryLayer)
  )
).context()

const call = async (path: string, input: unknown) => {
  const response = await handleLegacyRpc(
    new Request(`https://proxy.test/rpc/${path}`, {
      body: JSON.stringify({ json: input }),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    }),
    handlers
  )
  return { body: await response.json(), status: response.status }
}

const id = '0195b1a8-7c2e-7000-8000-000000000002'

test('a share failure answers the defined code old share sites read', async () => {
  expect(await call('shares/info', { id, token: null })).toMatchObject({
    body: { json: { code: 'LOCKED', defined: true } },
    status: 400,
  })
  expect(await call('shares/unlock', { id, password: 'guess' })).toMatchObject({
    body: {
      json: {
        code: 'WRONG_PASSWORD',
        defined: true,
        message: new WrongSharePassword().message,
      },
    },
  })
})

test('a share the proxy cannot read answers old share sites 400, as before Effect RPC', async () => {
  expect(
    await call('shares/check', {
      columnTypes: [{ id: 'name', type: 'text' }],
      columns: [{ id: 'name', kind: 'text', type: 'text' }],
      dialect: Dialect.Postgres,
      filters: [],
      orderBy: {},
      resourceId: id,
      schema: 'public',
      table: 'users',
    })
  ).toMatchObject({
    body: { json: { code: 'PRIVATE_HOST', defined: true } },
    status: 400,
  })
})

test('a host that does not resolve answers old apps 403, as before HostNotFound, and logs as one', async () => {
  const log = spyOn(console, 'log').mockImplementation(() => {})
  expect(
    await call('query/postgres/execute', {
      query: 'SELECT 1',
      resourceId: unresolvedId,
    })
  ).toMatchObject({
    body: {
      json: {
        code: 'FORBIDDEN',
        defined: false,
        message: expect.stringContaining('ENOTFOUND'),
      },
    },
    status: 403,
  })
  expect(log).toHaveBeenCalledWith(
    expect.anything(),
    'request',
    expect.objectContaining({ status: 400, tag: 'HostNotFound' })
  )
  log.mockRestore()
})

test('a share on a host that does not resolve answers old apps UNREACHABLE, as before ShareHostNotFound', async () => {
  expect(
    await call('shares/check', {
      columnTypes: [{ id: 'name', type: 'text' }],
      columns: [{ id: 'name', kind: 'text', type: 'text' }],
      dialect: Dialect.Postgres,
      filters: [],
      orderBy: {},
      resourceId: unresolvedId,
      schema: 'public',
      table: 'users',
    })
  ).toMatchObject({
    body: {
      json: {
        code: 'UNREACHABLE',
        defined: true,
        message: expect.stringContaining('ENOTFOUND'),
      },
    },
  })
})

test('a query on an old path takes its dialect from the path', async () => {
  const getSession = spyOn(globalThis, 'fetch').mockResolvedValue(
    Response.json(null)
  )
  try {
    expect(
      await call('query/postgres/transactionStatus', { txId: 'tx' })
    ).toMatchObject({ body: { json: { code: 'UNAUTHORIZED' } }, status: 401 })
    expect(getSession).toHaveBeenCalledTimes(1)
    expect(
      await call('query/postgres/transactionStatus', {
        dialect: Dialect.MySQL,
        txId: 'tx',
      })
    ).toMatchObject({ body: { json: { code: 'BAD_REQUEST' } }, status: 400 })
    expect(getSession).toHaveBeenCalledTimes(1)
  } finally {
    getSession.mockRestore()
  }
})
