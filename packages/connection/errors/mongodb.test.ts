import { describe, expect, it } from 'bun:test'

import { Dialect } from '@tamery/shared/enums/connection-type'
import {
  MongoClient,
  MongoNetworkError,
  MongoNetworkTimeoutError,
  MongoServerError,
  MongoServerSelectionError,
} from 'mongodb'

import type { MongodbErrorCode } from './codes/mongodb'
import { MONGODB_ERROR_CODES } from './codes/mongodb'
import { toDriverError } from './to-driver-error'

const serverError = (codeName: MongodbErrorCode, errmsg: string) =>
  new MongoServerError({
    code: MONGODB_ERROR_CODES[codeName],
    codeName,
    errmsg,
    ok: 0,
  })

describe('toDriverError on MongoDB', () => {
  it.each([
    ['AuthenticationFailed', 'Authentication failed.', 'AuthFailed'],
    [
      'Unauthorized',
      'not authorized on app to execute command',
      'AccessDenied',
    ],
    ['NamespaceNotFound', 'ns not found', 'NotFound'],
    ['FailedToParse', 'unknown operator: $foo', 'QuerySyntaxError'],
    ['WriteConflict', 'Write conflict during plan execution', 'Conflict'],
    ['Interrupted', 'operation was interrupted', 'Cancelled'],
    ['MaxTimeMSExpired', 'operation exceeded time limit', 'Timeout'],
    ['ExceededMemoryLimit', 'Exceeded memory limit', 'ResourceLimit'],
    ['ShutdownInProgress', 'The server is in quiesce mode', 'ConnectionFailed'],
    ['BadValue', 'bad value', 'DriverFailure'],
  ] as const)('reads %s as %s', (code, message, tag) => {
    expect(
      toDriverError(Dialect.MongoDB, serverError(code, message))
    ).toMatchObject({
      _tag: tag,
      code,
      dialect: Dialect.MongoDB,
      message,
    })
  })

  it.each([
    ['DuplicateKey', 'unique'],
    ['DocumentValidationFailure', 'check'],
  ] as const)('reads %s as a %s violation', (code, kind) => {
    expect(
      toDriverError(Dialect.MongoDB, serverError(code, 'rejected'))
    ).toMatchObject({
      _tag: 'ConstraintViolation',
      code,
      kind,
    })
  })

  it('reads a bare numeric code', () => {
    expect(
      toDriverError(
        Dialect.MongoDB,
        Object.assign(new Error('E11000 duplicate key error'), { code: 11_000 })
      )
    ).toMatchObject({ code: 'DuplicateKey', kind: 'unique' })
  })

  it.each([
    [
      'MongoNetworkError',
      () => new MongoNetworkError('connect ECONNREFUSED 127.0.0.1:27017'),
    ],
    [
      'MongoNetworkTimeoutError',
      () => new MongoNetworkTimeoutError('connection timed out'),
    ],
  ] as const)(
    'reads the driver error %s as a connection failure',
    (clientCode, error) => {
      expect(toDriverError(Dialect.MongoDB, error())).toMatchObject({
        _tag: 'ConnectionFailed',
        clientCode,
        code: null,
      })
    }
  )

  it('reads the error a client that finds no server throws', async () => {
    const client = new MongoClient('mongodb://127.0.0.1:1', {
      serverSelectionTimeoutMS: 50,
    })
    const error: unknown = await client
      .connect()
      .catch((error_: unknown) => error_)
    await client.close()
    expect(error).toBeInstanceOf(MongoServerSelectionError)
    expect(toDriverError(Dialect.MongoDB, error)).toMatchObject({
      _tag: 'ConnectionFailed',
      code: null,
    })
  })
})
