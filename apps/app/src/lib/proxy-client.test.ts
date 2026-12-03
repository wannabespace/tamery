import { expect, mock, test } from 'bun:test'

import { PROXY_ERROR_MESSAGE } from '@tamery/shared/constants'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { runRpc } from '@tamery/shared/rpc-client'

Object.assign(globalThis, { window: {} })
mock.module('~/lib/auth', () => ({ bearerToken: { get: () => null } }))
mock.module('~/utils/error', () => ({ handleUpdateRequired: () => {} }))
mock.module('~/lib/urls', () => ({
  apiUrl: 'https://api.test',
  proxyUrl: 'https://proxy.test',
}))

const { catchProxyUnreachable, proxy } = await import('./proxy-client')

test('a gateway answering for a dead proxy reads as the proxy being unreachable', async () => {
  globalThis.fetch = Object.assign(
    () =>
      Promise.resolve(
        Response.json(
          {
            error: 'bad_gateway',
            message: 'The target app is not responding. It may have crashed.',
          },
          { status: 502 }
        )
      ),
    { preconnect: fetch.preconnect }
  )
  await expect(
    runRpc(
      catchProxyUnreachable(
        proxy.GetTransactionStatus({ dialect: Dialect.Postgres, txId: 'tx' })
      )
    )
  ).rejects.toThrow(PROXY_ERROR_MESSAGE)
})
