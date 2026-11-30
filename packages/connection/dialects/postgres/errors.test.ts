import { describe, expect, it } from 'bun:test'

import { Dialect } from '@tamery/shared/enums/connection-type'
import { DatabaseError } from 'pg'

import { toDriverError } from '../../errors/to-driver-error'

const serverError = (
  code: string,
  message: string,
  fields: Partial<DatabaseError> = {}
) =>
  Object.assign(new DatabaseError(message, message.length, 'error'), {
    code,
    severity: 'ERROR',
    ...fields,
  })

describe('toDriverError on Postgres', () => {
  it.each([
    ['08006', 'connection failure', 'ConnectionFailed'],
    ['57P03', 'the database system is starting up', 'ConnectionFailed'],
    ['28P01', 'password authentication failed for user "me"', 'AuthFailed'],
    ['28000', 'role "me" does not exist', 'AuthFailed'],
    ['42501', 'permission denied for table t', 'AccessDenied'],
    ['3D000', 'database "shop" does not exist', 'NotFound'],
    ['42P01', 'relation "t" does not exist', 'NotFound'],
    ['42703', 'column "x" does not exist', 'NotFound'],
    ['42601', 'syntax error at or near "selec"', 'QuerySyntaxError'],
    ['40001', 'could not serialize access', 'Conflict'],
    ['40P01', 'deadlock detected', 'Conflict'],
    ['55P03', 'could not obtain lock on row', 'Conflict'],
    ['57014', 'canceling statement due to user request', 'Cancelled'],
    [
      '25P03',
      'terminating connection due to idle-in-transaction timeout',
      'Timeout',
    ],
    ['53300', 'sorry, too many clients already', 'ResourceLimit'],
    ['54000', 'index row size exceeds maximum', 'ResourceLimit'],
    ['22012', 'division by zero', 'DriverFailure'],
  ] as const)('reads SQLSTATE %s (%s) as %s', (code, message, tag) => {
    expect(
      toDriverError(Dialect.Postgres, serverError(code, message))
    ).toMatchObject({
      _tag: tag,
      code,
      dialect: Dialect.Postgres,
      message,
      sqlState: code,
    })
  })

  it.each([
    ['23505', 'unique'],
    ['23503', 'foreignKey'],
    ['23001', 'foreignKey'],
    ['23502', 'notNull'],
    ['23514', 'check'],
  ] as const)(
    'reads %s as a %s violation with its constraint and table',
    (code, kind) => {
      expect(
        toDriverError(
          Dialect.Postgres,
          serverError(code, 'violates a constraint', {
            constraint: 'users_email_key',
            detail: 'Key (email)=(me@acme.io) already exists.',
            table: 'users',
          })
        )
      ).toMatchObject({
        _tag: 'ConstraintViolation',
        code,
        constraint: 'users_email_key',
        kind,
        table: 'users',
      })
    }
  )

  it('never keeps the detail, which holds the row values', () => {
    expect(
      JSON.stringify(
        toDriverError(
          Dialect.Postgres,
          serverError(
            '23505',
            'duplicate key value violates unique constraint',
            {
              detail: 'Key (email)=(me@acme.io) already exists.',
            }
          )
        )
      )
    ).not.toContain('me@acme.io')
  })

  it('reads the code of a wrapped driver error', () => {
    expect(
      toDriverError(
        Dialect.Postgres,
        new Error('query failed', { cause: serverError('28P01', 'x') })
      )
    ).toMatchObject({
      _tag: 'AuthFailed',
      code: '28P01',
      message: 'query failed',
    })
  })

  it('leaves a client-side failure without a code', () => {
    expect(
      toDriverError(
        Dialect.Postgres,
        new Error(
          'SASL: SCRAM-SERVER-FIRST-MESSAGE: client password must be a string'
        )
      )
    ).toMatchObject({ _tag: 'DriverFailure', code: null, sqlState: null })
  })
})
