import { describe, expect, it } from 'bun:test'

import { Dialect } from '@tamery/shared/enums/connection-type'

import { SSH_ELSEWHERE, tunnelError } from '../ssh/params'
import { toDriverError } from './to-driver-error'

const systemError = (code: string, message: string) =>
  Object.assign(new Error(message), { code, errno: -61, syscall: 'connect' })

describe('toDriverError on network failures', () => {
  it.each([
    ['ECONNREFUSED', 'connect ECONNREFUSED 127.0.0.1:5432'],
    ['ENOTFOUND', 'getaddrinfo ENOTFOUND db.acme.io'],
    ['ETIMEDOUT', 'connect ETIMEDOUT 10.0.3.4:5432'],
    ['EHOSTUNREACH', 'connect EHOSTUNREACH 2a05::1:5432'],
    ['DEPTH_ZERO_SELF_SIGNED_CERT', 'self-signed certificate'],
    [
      'ERR_TLS_CERT_ALTNAME_INVALID',
      "Hostname/IP does not match certificate's altnames",
    ],
  ] as const)('reads the code %s on the error', (code, message) => {
    expect(
      toDriverError(Dialect.Postgres, systemError(code, message))
    ).toMatchObject({ _tag: 'ConnectionFailed', clientCode: code, code: null })
  })

  it("reads the code Node puts in a fetch failure's cause", () => {
    expect(
      toDriverError(
        Dialect.SQLite,
        new TypeError('fetch failed', {
          cause: new AggregateError(
            [systemError('ECONNREFUSED', 'connect ECONNREFUSED ::1:8080')],
            'connect failed'
          ),
        })
      )
    ).toMatchObject({ _tag: 'ConnectionFailed', clientCode: 'ECONNREFUSED' })
  })

  it.each([
    [
      Dialect.MSSQL,
      'Failed to connect to db.acme.io:1433 - connect ECONNREFUSED 1.2.3.4:1433',
      'ECONNREFUSED',
    ],
    [Dialect.Oracle, 'connect ETIMEDOUT 1.2.3.4:1521', 'ETIMEDOUT'],
    [
      Dialect.ClickHouse,
      'write EPROTO error:100000f7:SSL routines:OPENSSL_internal:WRONG_VERSION_NUMBER',
      'EPROTO',
    ],
  ] as const)(
    'reads the code a %s driver kept only in %p',
    (dialect, message, clientCode) => {
      expect(toDriverError(dialect, new Error(message))).toMatchObject({
        _tag: 'ConnectionFailed',
        clientCode,
      })
    }
  )

  it.each([
    'unable to verify the first certificate',
    'certificate has expired',
    tunnelError("Can't reach the SSH host: ENOTFOUND").message,
    SSH_ELSEWHERE,
  ])('reads %p as a connection failure', (message) => {
    expect(toDriverError(Dialect.MySQL, new Error(message))).toMatchObject({
      _tag: 'ConnectionFailed',
      code: null,
    })
  })
})
