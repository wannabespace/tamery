import { expect, mock, test } from 'bun:test'

import { PROXY_ERROR_MESSAGE } from '@tamery/shared/constants'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { Effect } from 'effect'
import { RpcClientError } from 'effect/rpc'

Object.assign(globalThis, { window: {} })
mock.module('~/core/auth/auth', () => ({ bearerToken: { get: () => null } }))
mock.module('~/core/api/urls', () => ({
  apiUrl: 'https://api.test',
  proxyUrl: 'https://proxy.test',
}))

const updateRequired = mock()
mock.module('~/utils/error', () => ({ handleUpdateRequired: updateRequired }))

const { catchProxyUnreachable, ProxyClient } = await import('./proxy-client')

const answerWith = (respond: () => Promise<Response>) => {
  globalThis.fetch = Object.assign(respond, { preconnect: fetch.preconnect })
  return Effect.runPromise(
    catchProxyUnreachable(
      Effect.andThen(ProxyClient, (proxy) =>
        proxy.GetTransactionStatus({ dialect: Dialect.Postgres, txId: 'tx' })
      )
    ).pipe(Effect.provide(ProxyClient.layer))
  )
}

test('a gateway answering for a dead proxy reads as the proxy being unreachable', async () => {
  await expect(
    answerWith(() =>
      Promise.resolve(
        Response.json(
          {
            error: 'bad_gateway',
            message: 'The target app is not responding. It may have crashed.',
          },
          { status: 502 }
        )
      )
    )
  ).rejects.toMatchObject({
    _tag: 'ProxyUnreachable',
    message: PROXY_ERROR_MESSAGE,
  })
})

test('a request that never reached the proxy reads as the proxy being unreachable', async () => {
  await expect(
    answerWith(() => Promise.reject(new TypeError('Failed to fetch')))
  ).rejects.toMatchObject({ _tag: 'ProxyUnreachable' })
})

test.each([401, 404, 426])(
  'a proxy answering %i is not read as the proxy being unreachable',
  async (status) => {
    await expect(
      answerWith(() => Promise.resolve(new Response(null, { status })))
    ).rejects.toMatchObject({ _tag: 'RpcClientError' })
  }
)

test('a 426 asks for an update and nothing else', async () => {
  updateRequired.mockClear()
  await expect(
    answerWith(() => Promise.resolve(new Response(null, { status: 426 })))
  ).rejects.toMatchObject({ _tag: 'RpcClientError' })
  expect(updateRequired).toHaveBeenCalled()
})

test('an undeclared failure on the proxy is not read as the proxy being unreachable', async () => {
  const defect = new RpcClientError.RpcClientError({
    reason: new RpcClientError.RpcClientDefect({
      cause: null,
      message: 'proxy.GetTransactionStatus failed unexpectedly',
    }),
  })
  await expect(
    Effect.runPromise(catchProxyUnreachable(Effect.fail(defect)))
  ).rejects.toBe(defect)
})
