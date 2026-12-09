import { expect, test } from 'bun:test'

import { Effect } from 'effect'

import { assertSystemTrust } from './system-trust'

const check = (connectionString: string) =>
  Effect.runPromise(
    assertSystemTrust(connectionString).pipe(
      Effect.match({
        onFailure: (failure) => failure,
        onSuccess: (success) => success,
      })
    )
  )

test.each([
  'postgresql://u:p@db.example.com/app',
  'postgresql://u:p@db.example.com/app?sslmode=require',
  'postgresql://u:p@db.example.com/app?sslmode=verify-full',
  'postgresql://u:p@db.example.com/app?sslmode=no-verify',
  'mysql://u:p@db.example.com/app?ssl=true',
  'https://u:p@ch.example.com:8443/default',
])('system roots are enough for %s', async (connectionString) => {
  expect(await check(connectionString)).toBeUndefined()
})

test.each([
  [
    'postgresql://u:p@db.example.com/app?sslmode=verify-full&sslrootcert=/ca.pem',
    ['sslrootcert'],
  ],
  [
    'postgresql://u:p@db.example.com/app?sslcert=/c.pem&sslkey=/k.pem',
    ['sslcert', 'sslkey'],
  ],
  ['mysql://u:p@db.example.com/app?SSLCA=-----BEGIN', ['sslca']],
  ['mysql://u:p@db.example.com/app?sslpfx=/c.p12', ['sslpfx']],
])(
  'a private certificate is refused for %s',
  async (connectionString, params) => {
    expect(await check(connectionString)).toMatchObject({
      _tag: 'PrivateCertificateUnsupported',
      params,
    })
  }
)
