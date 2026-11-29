import { describe, expect, it } from 'bun:test'

import { Dialect } from '@tamery/shared/enums/connection-type'

import { MYSQL_ERROR_CODES } from './codes/mysql'
import type { MysqlErrorCode } from './codes/mysql'
import { toDriverError } from './to-driver-error'

const serverError = (code: MysqlErrorCode, sqlState: string, message: string) =>
  Object.assign(new Error(message), {
    code,
    errno: MYSQL_ERROR_CODES[code],
    fatal: false,
    sqlMessage: message,
    sqlState,
  })

describe('toDriverError on MySQL', () => {
  it.each([
    [
      'ER_ACCESS_DENIED_ERROR',
      '28000',
      "Access denied for user 'me'@'%' (using password: YES)",
      'AuthFailed',
    ],
    [
      'ER_ACCOUNT_HAS_BEEN_LOCKED',
      'HY000',
      "Access denied for user 'me'@'%'. Account is locked.",
      'AuthFailed',
    ],
    [
      'ER_MUST_CHANGE_PASSWORD_LOGIN',
      'HY000',
      'Your password has expired.',
      'AuthFailed',
    ],
    [
      'ER_DBACCESS_DENIED_ERROR',
      '42000',
      "Access denied for user 'me'@'%' to database 'app'",
      'AccessDenied',
    ],
    [
      'ER_HOST_NOT_PRIVILEGED',
      'HY000',
      "Host '203.0.113.7' is not allowed to connect to this MySQL server",
      'AccessDenied',
    ],
    [
      'ER_TABLEACCESS_DENIED_ERROR',
      '42000',
      'SELECT command denied to user',
      'AccessDenied',
    ],
    ['ER_BAD_DB_ERROR', '42000', "Unknown database 'shop'", 'NotFound'],
    ['ER_NO_SUCH_TABLE', '42S02', "Table 'app.t' doesn't exist", 'NotFound'],
    [
      'ER_BAD_FIELD_ERROR',
      '42S22',
      "Unknown column 'x' in 'field list'",
      'NotFound',
    ],
    [
      'ER_PARSE_ERROR',
      '42000',
      'You have an error in your SQL syntax',
      'QuerySyntaxError',
    ],
    [
      'ER_LOCK_DEADLOCK',
      '40001',
      'Deadlock found when trying to get lock',
      'Conflict',
    ],
    ['ER_LOCK_WAIT_TIMEOUT', 'HY000', 'Lock wait timeout exceeded', 'Conflict'],
    [
      'ER_QUERY_INTERRUPTED',
      '70100',
      'Query execution was interrupted',
      'Cancelled',
    ],
    [
      'ER_QUERY_TIMEOUT',
      'HY000',
      'Query execution was interrupted, maximum statement execution time exceeded',
      'Timeout',
    ],
    ['ER_CON_COUNT_ERROR', '08004', 'Too many connections', 'ResourceLimit'],
    [
      'ER_SERVER_SHUTDOWN',
      '08S01',
      'Server shutdown in progress',
      'ConnectionFailed',
    ],
    ['ER_DIVISION_BY_ZERO', '22012', 'Division by 0', 'DriverFailure'],
  ] as const)(
    'reads %s with SQLSTATE %s (%s) as %s',
    (code, sqlState, message, tag) => {
      expect(
        toDriverError(Dialect.MySQL, serverError(code, sqlState, message))
      ).toMatchObject({ _tag: tag, code, dialect: Dialect.MySQL, sqlState })
    }
  )

  it.each([
    ['ER_DUP_ENTRY', '23000', 'unique'],
    ['ER_NO_REFERENCED_ROW_2', '23000', 'foreignKey'],
    ['ER_ROW_IS_REFERENCED_2', '23000', 'foreignKey'],
    ['ER_BAD_NULL_ERROR', '23000', 'notNull'],
    ['ER_CHECK_CONSTRAINT_VIOLATED', 'HY000', 'check'],
  ] as const)(
    'reads %s with SQLSTATE %s as a %s violation',
    (code, sqlState, kind) => {
      expect(
        toDriverError(Dialect.MySQL, serverError(code, sqlState, 'violation'))
      ).toMatchObject({ _tag: 'ConstraintViolation', code, kind })
    }
  )

  it('falls back to the SQLSTATE class for a code MariaDB alone sends', () => {
    expect(
      toDriverError(
        Dialect.MySQL,
        Object.assign(new Error('Lost connection'), {
          errno: 4029,
          sqlState: '08S01',
        })
      )
    ).toMatchObject({ _tag: 'ConnectionFailed', code: null, sqlState: '08S01' })
  })

  it('reads a lost connection mysql2 reports with its own code', () => {
    expect(
      toDriverError(
        Dialect.MySQL,
        Object.assign(
          new Error('Connection lost: The server closed the connection.'),
          {
            code: 'PROTOCOL_CONNECTION_LOST',
            fatal: true,
          }
        )
      )
    ).toMatchObject({
      _tag: 'ConnectionFailed',
      clientCode: 'PROTOCOL_CONNECTION_LOST',
      code: null,
    })
  })
})
