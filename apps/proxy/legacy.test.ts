import { expect, mock, spyOn, test } from 'bun:test'

import { queryLayer } from '@tamery/connection/queries/executors'
import { ShareLocked, WrongSharePassword } from '@tamery/shared/errors/shares'
import { Effect, Layer, ManagedRuntime } from 'effect'

mock.module('~/env', () => ({
  env: { API_URL: 'https://api.test' },
  nodeEnv: 'test',
}))
const { ApiClient } = await import('~/api-client')
const { ShareRows } = await import('~/share-rows')
const { proxyHandlers } = await import('./handlers')
const { handleLegacyRpc } = await import('./legacy')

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

test('a query on an old path takes its dialect from the path', async () => {
  const getSession = spyOn(globalThis, 'fetch').mockResolvedValue(
    Response.json(null)
  )
  try {
    expect(
      await call('query/postgres/transactionStatus', { txId: 'tx' })
    ).toMatchObject({ body: { json: { code: 'UNAUTHORIZED' } }, status: 401 })
    expect(getSession).toHaveBeenCalledTimes(1)
  } finally {
    getSession.mockRestore()
  }
})
