import { describe, expect, it } from 'bun:test'

import { ClickHouseError, parseError } from '@clickhouse/client'
import { Dialect } from '@tamery/shared/enums/connection-type'

import { toDriverError } from '../../errors/to-driver-error'

describe('toDriverError on ClickHouse', () => {
  it.each([
    ['516', 'AUTHENTICATION_FAILED', 'AuthFailed'],
    ['497', 'ACCESS_DENIED', 'AccessDenied'],
    ['164', 'READONLY', 'AccessDenied'],
    ['60', 'UNKNOWN_TABLE', 'NotFound'],
    ['81', 'UNKNOWN_DATABASE', 'NotFound'],
    ['47', 'UNKNOWN_IDENTIFIER', 'NotFound'],
    ['62', 'SYNTAX_ERROR', 'QuerySyntaxError'],
    ['394', 'QUERY_WAS_CANCELLED', 'Cancelled'],
    ['159', 'TIMEOUT_EXCEEDED', 'Timeout'],
    ['241', 'MEMORY_LIMIT_EXCEEDED', 'ResourceLimit'],
    ['210', 'NETWORK_ERROR', 'ConnectionFailed'],
    ['469', 'VIOLATED_CONSTRAINT', 'ConstraintViolation'],
    ['43', 'ILLEGAL_TYPE_OF_ARGUMENT', 'DriverFailure'],
  ] as const)('reads %s %s as %s', (code, type, tag) => {
    expect(
      toDriverError(
        Dialect.ClickHouse,
        new ClickHouseError({ code, message: 'server error', type })
      )
    ).toMatchObject({ _tag: tag, code: type, dialect: Dialect.ClickHouse })
  })

  it('reads the error a server appends as a text row', () => {
    expect(
      toDriverError(
        Dialect.ClickHouse,
        parseError(
          'Code: 60. DB::Exception: Table default.t does not exist. (UNKNOWN_TABLE) (version 24.8.1.1)'
        )
      )
    ).toMatchObject({ _tag: 'NotFound', code: 'UNKNOWN_TABLE' })
  })

  it('reads the number when the type is missing', () => {
    expect(
      toDriverError(
        Dialect.ClickHouse,
        new Error('Syntax error', {
          cause: Object.assign(new Error('x'), { code: '62' }),
        })
      )
    ).toMatchObject({ _tag: 'QuerySyntaxError', code: 'SYNTAX_ERROR' })
  })
})
