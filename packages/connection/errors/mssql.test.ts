import { describe, expect, it } from 'bun:test'

import { Dialect } from '@tamery/shared/enums/connection-type'
import { ConnectionError, RequestError } from 'mssql'

import type { MssqlErrorCode } from './codes/mssql'
import { MSSQL_ERROR_CODES } from './codes/mssql'
import { toDriverError } from './to-driver-error'

const requestError = (code: MssqlErrorCode, message: string) =>
  Object.assign(new RequestError(message, 'EREQUEST'), {
    class: 14,
    number: MSSQL_ERROR_CODES[code],
    state: 1,
  })

describe('toDriverError on SQL Server', () => {
  it.each([
    ['LOGIN_FAILED', 'AuthFailed'],
    ['ACCOUNT_LOCKED', 'AuthFailed'],
    ['PASSWORD_EXPIRED', 'AuthFailed'],
    ['OBJECT_PERMISSION_DENIED', 'AccessDenied'],
    ['COLUMN_PERMISSION_DENIED', 'AccessDenied'],
    ['FIREWALL_BLOCKED', 'AccessDenied'],
    ['INVALID_OBJECT', 'NotFound'],
    ['INVALID_COLUMN', 'NotFound'],
    ['CANNOT_OPEN_DATABASE', 'NotFound'],
    ['INCORRECT_SYNTAX', 'QuerySyntaxError'],
    ['INCORRECT_SYNTAX_KEYWORD', 'QuerySyntaxError'],
    ['DEADLOCK_VICTIM', 'Conflict'],
    ['LOCK_TIMEOUT', 'Conflict'],
    ['TRANSACTION_LOG_FULL', 'ResourceLimit'],
  ] as const)('reads %s as %s', (code, tag) => {
    expect(
      toDriverError(Dialect.MSSQL, requestError(code, 'server error'))
    ).toMatchObject({ _tag: tag, code, dialect: Dialect.MSSQL })
  })

  it.each([
    ['UNIQUE_CONSTRAINT', 'Violation of UNIQUE KEY constraint', 'unique'],
    ['UNIQUE_INDEX', 'Cannot insert duplicate key row', 'unique'],
    ['NOT_NULL', 'Cannot insert the value NULL into column', 'notNull'],
    [
      'CHECK_OR_FOREIGN_KEY',
      'The INSERT statement conflicted with the FOREIGN KEY constraint "fk"',
      'foreignKey',
    ],
    [
      'CHECK_OR_FOREIGN_KEY',
      'The INSERT statement conflicted with the CHECK constraint "ck"',
      'check',
    ],
  ] as const)('reads %s (%s) as a %s violation', (code, message, kind) => {
    expect(
      toDriverError(Dialect.MSSQL, requestError(code, message))
    ).toMatchObject({ _tag: 'ConstraintViolation', code, kind })
  })

  it.each([
    [
      'ELOGIN',
      'AuthFailed',
      () => new ConnectionError("Login failed for user 'sa'.", 'ELOGIN'),
    ],
    [
      'ESOCKET',
      'ConnectionFailed',
      () => new ConnectionError('Connection lost - socket hang up', 'ESOCKET'),
    ],
    [
      'ETIMEOUT',
      'ConnectionFailed',
      () => new ConnectionError('Failed to connect in 15000ms', 'ETIMEOUT'),
    ],
    [
      'ETIMEOUT',
      'Timeout',
      () =>
        new RequestError(
          'Timeout: Request failed to complete in 15000ms',
          'ETIMEOUT'
        ),
    ],
    ['ECANCEL', 'Cancelled', () => new RequestError('Canceled.', 'ECANCEL')],
  ] as const)('reads the driver code %s as %s', (clientCode, tag, error) => {
    expect(toDriverError(Dialect.MSSQL, error())).toMatchObject({
      _tag: tag,
      clientCode,
      code: null,
    })
  })
})
