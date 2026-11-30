import { expect, test } from 'bun:test'

import { getDbConnection } from './db-tls'

test.each([
  ['no-verify', { rejectUnauthorized: false }],
  ['verify-full', {}],
  ['bogus', {}],
])('sslmode=%s gives TLS like pg and leaves the url', (mode, ssl) => {
  expect(
    getDbConnection(`postgresql://app:secret@10.0.0.3/tamery?sslmode=${mode}`)
  ).toEqual({ ssl, url: 'postgresql://app:secret@10.0.0.3/tamery' })
})
