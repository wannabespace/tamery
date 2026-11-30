import { describe, expect, it } from 'bun:test'
import { DatabaseSync } from 'node:sqlite'

import { LibsqlError } from '@libsql/client'
import { Dialect } from '@tamery/shared/enums/connection-type'

import { toDriverError } from '../../errors/to-driver-error'

const database = new DatabaseSync(':memory:')
database.exec(
  "CREATE TABLE p (id INTEGER PRIMARY KEY); CREATE TABLE t (id INTEGER PRIMARY KEY, email TEXT UNIQUE, name TEXT NOT NULL, age INTEGER CHECK (age > 0), p INTEGER REFERENCES p (id)); PRAGMA foreign_keys = ON; INSERT INTO t (id, email, name) VALUES (1, 'a', 'a')"
)

const failure = (sql: string) => {
  try {
    database.exec(sql)
  } catch (error) {
    return error
  }
  throw new Error(`${sql} ran`)
}

describe('toDriverError on SQLite', () => {
  it.each([
    [
      "INSERT INTO t (id, email, name) VALUES (1, 'b', 'b')",
      'SQLITE_CONSTRAINT_PRIMARYKEY',
      'unique',
    ],
    [
      "INSERT INTO t (id, email, name) VALUES (2, 'a', 'b')",
      'SQLITE_CONSTRAINT_UNIQUE',
      'unique',
    ],
    [
      "INSERT INTO t (id, email) VALUES (2, 'b')",
      'SQLITE_CONSTRAINT_NOTNULL',
      'notNull',
    ],
    [
      "INSERT INTO t (id, email, name, age) VALUES (2, 'b', 'b', 0)",
      'SQLITE_CONSTRAINT_CHECK',
      'check',
    ],
    [
      "INSERT INTO t (id, email, name, p) VALUES (2, 'b', 'b', 9)",
      'SQLITE_CONSTRAINT_FOREIGNKEY',
      'foreignKey',
    ],
  ] as const)('reads node:sqlite failing %s as %s', (sql, code, kind) => {
    expect(toDriverError(Dialect.SQLite, failure(sql))).toMatchObject({
      _tag: 'ConstraintViolation',
      code,
      dialect: Dialect.SQLite,
      kind,
    })
  })

  it.each([
    ['SELEC 1', 'QuerySyntaxError'],
    ['SELECT * FROM missing', 'NotFound'],
    ['SELECT nope FROM t', 'NotFound'],
    ['SELECT abs(1, 2)', 'DriverFailure'],
  ] as const)('reads the bare SQLITE_ERROR of %s by its text', (sql, tag) => {
    expect(toDriverError(Dialect.SQLite, failure(sql))).toMatchObject({
      _tag: tag,
      code: 'SQLITE_ERROR',
    })
  })

  it('reads the extended code libSQL reports', () => {
    expect(
      toDriverError(
        Dialect.SQLite,
        new Error('UNIQUE constraint failed: t.email', {
          cause: new LibsqlError(
            'SQLite error: UNIQUE constraint failed: t.email',
            'SQLITE_CONSTRAINT',
            'SQLITE_CONSTRAINT_UNIQUE',
            2067
          ),
        })
      )
    ).toMatchObject({
      _tag: 'ConstraintViolation',
      code: 'SQLITE_CONSTRAINT_UNIQUE',
      kind: 'unique',
      message: 'UNIQUE constraint failed: t.email',
    })
  })

  it.each([
    ['SQLITE_BUSY', 'Conflict'],
    ['SQLITE_READONLY', 'AccessDenied'],
    ['SQLITE_CANTOPEN', 'NotFound'],
    ['SQLITE_INTERRUPT', 'Cancelled'],
    ['SQLITE_FULL', 'ResourceLimit'],
    ['SQLITE_NOTADB', 'DriverFailure'],
  ] as const)('reads the code Bun reports, %s, as %s', (code, tag) => {
    expect(
      toDriverError(
        Dialect.SQLite,
        Object.assign(new Error('failed'), { code, errno: 0 })
      )
    ).toMatchObject({ _tag: tag, code })
  })

  it('reads the code D1 leaves only in its text', () => {
    expect(
      toDriverError(
        Dialect.SQLite,
        new Error('D1_ERROR: no such table: t: SQLITE_ERROR')
      )
    ).toMatchObject({ _tag: 'NotFound', code: 'SQLITE_ERROR' })
  })

  it('leaves a libSQL HTTP failure without a SQLite code', () => {
    expect(
      toDriverError(
        Dialect.SQLite,
        new LibsqlError('Server returned HTTP status 401', 'SERVER_ERROR')
      )
    ).toMatchObject({ _tag: 'DriverFailure', code: null })
  })
})
