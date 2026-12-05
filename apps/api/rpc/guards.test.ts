import { expect, test } from 'bun:test'

import { ApiRpcs } from '@tamery/api-contract/rpcs'

// WARN(security): Add a tag only for a procedure anyone may call signed out; everything else needs a session or the proxy's secret.
const PUBLIC = new Set([
  'ContactSales',
  'ExchangeSignInChallenge',
  'GetBanner',
  'GetUserCount',
  'HasPasskey',
  'ListenSignInChallenge',
  'ListReleases',
])

const GUARDS = new Set([
  'rpc/AiPermissions',
  'rpc/Auth',
  'rpc/Permissions',
  'shares/ProxySecret',
])

const rpcs = [...ApiRpcs.requests.values()].map((rpc) => ({
  middlewares: [...rpc.middlewares].map((middleware) => middleware.key),
  tag: rpc._tag,
}))

test.each(rpcs)(
  '$tag is logged and guarded unless public',
  ({ middlewares, tag }) => {
    expect(middlewares).toContain('rpc/RequestLog')
    expect(middlewares.some((key) => GUARDS.has(key))).toBe(!PUBLIC.has(tag))
  }
)

test('every public procedure still exists', () => {
  const tags = new Set<string>(rpcs.map(({ tag }) => tag))
  expect([...PUBLIC].filter((tag) => !tags.has(tag))).toEqual([])
})
