import { describe, expect, it } from 'bun:test'

import { Dialect } from '@tamery/shared/enums/connection-type'

import { toDriverError } from '../../errors/to-driver-error'

const oracleError = (code: string, message: string) =>
  Object.assign(new Error(`${code}: ${message}`), {
    code,
    errorNum: Number(code.slice(4)),
    offset: 0,
  })

describe('toDriverError on Oracle', () => {
  it.each([
    [
      'ORA-01017',
      'invalid credential or not authorized; logon denied',
      'AuthFailed',
    ],
    ['ORA-28000', 'the account is locked', 'AuthFailed'],
    ['ORA-28001', 'the password has expired', 'AuthFailed'],
    ['ORA-01031', 'insufficient privileges', 'AccessDenied'],
    ['ORA-01045', 'user lacks CREATE SESSION privilege', 'AccessDenied'],
    ['ORA-00942', 'table or view does not exist', 'NotFound'],
    ['ORA-12514', 'listener does not currently know of service', 'NotFound'],
    [
      'NJS-518',
      'cannot connect to Oracle Database. Service "NOPE" is not registered',
      'NotFound',
    ],
    ['ORA-00933', 'SQL command not properly ended', 'QuerySyntaxError'],
    ['ORA-00060', 'deadlock detected', 'Conflict'],
    ['ORA-08177', "can't serialize access", 'Conflict'],
    ['ORA-01013', 'user requested cancel of current operation', 'Cancelled'],
    ['NJS-123', 'call timeout of 5000 ms exceeded', 'Timeout'],
    ['ORA-00020', 'maximum number of processes exceeded', 'ResourceLimit'],
    ['ORA-12541', 'TNS:no listener', 'ConnectionFailed'],
    [
      'NJS-503',
      'connection to host db port 1521 could not be established',
      'ConnectionFailed',
    ],
    ['DPI-1080', 'connection was closed by ORA-3113', 'ConnectionFailed'],
  ] as const)('reads %s as %s', (code, message, tag) => {
    expect(
      toDriverError(Dialect.Oracle, oracleError(code, message))
    ).toMatchObject({
      _tag: tag,
      code,
      dialect: Dialect.Oracle,
    })
  })

  it.each([
    ['ORA-00001', 'unique'],
    ['ORA-02291', 'foreignKey'],
    ['ORA-02292', 'foreignKey'],
    ['ORA-01400', 'notNull'],
    ['ORA-02290', 'check'],
  ] as const)('reads %s as a %s violation', (code, kind) => {
    expect(
      toDriverError(Dialect.Oracle, oracleError(code, 'violated'))
    ).toMatchObject({
      _tag: 'ConstraintViolation',
      code,
      kind,
    })
  })

  it('keeps a code it does not list out of the error', () => {
    expect(
      toDriverError(
        Dialect.Oracle,
        oracleError('ORA-00955', 'name is already used')
      )
    ).toMatchObject({ _tag: 'DriverFailure', code: null })
  })
})
