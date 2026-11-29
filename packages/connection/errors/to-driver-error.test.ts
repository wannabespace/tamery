import { describe, expect, it } from 'bun:test'

import { Dialect } from '@tamery/shared/enums/connection-type'
import { Redacted, Schema } from 'effect'
import { DatabaseError } from 'pg'

import { AuthFailed, DriverErrorSchema } from './errors'
import { toDriverError } from './to-driver-error'

const authFailed = new AuthFailed({
  cause: Redacted.make(new Error('password authentication failed')),
  clientCode: null,
  code: '28P01',
  dialect: Dialect.Postgres,
  message: 'password authentication failed for user "me"',
  sqlState: '28P01',
})

describe('toDriverError', () => {
  it('returns a driver error as it is', () => {
    expect(toDriverError(Dialect.MySQL, authFailed)).toBe(authFailed)
  })

  it('reads anything it cannot classify as a driver failure', () => {
    expect(toDriverError(Dialect.Postgres, 'boom')).toMatchObject({
      _tag: 'DriverFailure',
      clientCode: null,
      code: null,
      message: 'boom',
      sqlState: null,
    })
  })

  it('redacts a connection string a driver echoes', () => {
    expect(
      toDriverError(
        Dialect.MongoDB,
        new Error('Invalid scheme in mongodb://me:hunter2@db.acme.io/app')
      ).message
    ).not.toContain('hunter2')
  })

  it('round-trips through its schema across a process boundary', () => {
    const error = toDriverError(
      Dialect.Postgres,
      Object.assign(new DatabaseError('duplicate key value', 0, 'error'), {
        code: '23505',
        constraint: 'users_email_key',
        table: 'users',
      })
    )
    const sent = structuredClone(Schema.encodeSync(DriverErrorSchema)(error))
    const received = Schema.decodeUnknownSync(DriverErrorSchema)(sent)
    expect(received).toBeInstanceOf(Error)
    expect(received).toStrictEqual(error)
  })

  it('refuses a code no dialect has', () => {
    expect(() =>
      Schema.decodeUnknownSync(DriverErrorSchema)({
        ...Schema.encodeSync(DriverErrorSchema)(authFailed),
        code: 'NOPE',
      })
    ).toThrow()
  })
})
