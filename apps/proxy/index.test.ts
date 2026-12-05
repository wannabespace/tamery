import { expect, mock, spyOn, test } from 'bun:test'

import { VERSION_HEADER } from '@tamery/shared/rpc'

mock.module('~/env', () => ({
  env: {
    API_URL: 'https://api.test',
    MAIN_URL: 'https://tamery.test',
    PROXY_SHARED_SECRET: 'x'.repeat(32),
  },
  nodeEnv: 'test',
}))
const { default: proxy } = await import('./index')

const withoutSession = async (request: Request) => {
  const getSession = spyOn(globalThis, 'fetch').mockResolvedValue(
    Response.json(null)
  )
  try {
    return await proxy.fetch(request)
  } finally {
    getSession.mockRestore()
  }
}

// WARN(deprecated): Tests 0.x legacy oRPC; remove after 2027-01.
test('a request without a 1.x version reaches legacy oRPC on /rpc, as on main', async () => {
  const headerSets: Record<string, string>[] = [
    {},
    { [VERSION_HEADER]: '0.99.6' },
  ]
  for (const headers of headerSets) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one request per version
    const response = await withoutSession(
      new Request('https://proxy.test/rpc/query/postgres/transactionStatus', {
        body: JSON.stringify({ json: { txId: 'tx' } }),
        headers: { 'content-type': 'application/json', ...headers },
        method: 'POST',
      })
    )
    expect(response.status).toBe(401)
    // oxlint-disable-next-line eslint/no-await-in-loop -- one request per version
    expect(await response.json()).toMatchObject({
      json: { code: 'UNAUTHORIZED' },
    })
  }
})

test('a 1.x request reaches Effect RPC on the same path', async () => {
  const response = await withoutSession(
    new Request('https://proxy.test/rpc/', {
      body: `${JSON.stringify({
        _tag: 'Request',
        headers: [],
        id: '1',
        payload: { dialect: 'postgres', txId: 'tx' },
        tag: 'GetTransactionStatus',
      })}\n`,
      headers: {
        'content-type': 'application/ndjson',
        [VERSION_HEADER]: '1.0.0',
      },
      method: 'POST',
    })
  )
  expect(response.headers.get('content-type')).toContain('ndjson')
  expect(await response.text()).toContain('"_tag":"Exit"')
})
