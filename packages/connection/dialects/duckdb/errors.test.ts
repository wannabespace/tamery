import { afterAll, describe, expect, it } from 'bun:test'

import { DuckDBInstance } from '@duckdb/node-api'
import { Dialect } from '@tamery/shared/enums/connection-type'

import { toDriverError } from '../../errors/to-driver-error'

const instance = await DuckDBInstance.create(':memory:')
const connection = await instance.connect()
await connection.run(
  "CREATE TABLE p (id INTEGER PRIMARY KEY); CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT NOT NULL, age INTEGER CHECK (age > 0), p INTEGER REFERENCES p (id)); INSERT INTO t VALUES (1, 'a', 1, NULL)"
)
afterAll(() => {
  connection.closeSync()
  instance.closeSync()
})

const failure = async (sql: string) => {
  try {
    await connection.run(sql)
  } catch (error) {
    return error
  }
  throw new Error(`${sql} ran`)
}

describe('toDriverError on DuckDB', () => {
  it.each([
    ['SELECT * FROM missing', 'CATALOG', 'NotFound'],
    ['CREATE TABLE t (id INTEGER)', 'CATALOG', 'DriverFailure'],
    ['SELEC 1', 'PARSER', 'QuerySyntaxError'],
    ['SELECT nope FROM t', 'BINDER', 'DriverFailure'],
    ["SELECT 'x'::INTEGER", 'CONVERSION', 'DriverFailure'],
  ] as const)('reads %s as %s %s', async (sql, code, tag) => {
    expect(toDriverError(Dialect.DuckDB, await failure(sql))).toMatchObject({
      _tag: tag,
      code,
      dialect: Dialect.DuckDB,
    })
  })

  it.each([
    ["INSERT INTO t VALUES (1, 'b', 1, NULL)", 'unique'],
    ['INSERT INTO t VALUES (2, NULL, 1, NULL)', 'notNull'],
    ["INSERT INTO t VALUES (2, 'b', 0, NULL)", 'check'],
    ["INSERT INTO t VALUES (2, 'b', 1, 9)", 'foreignKey'],
  ] as const)('reads %s as a %s violation', async (sql, kind) => {
    expect(toDriverError(Dialect.DuckDB, await failure(sql))).toMatchObject({
      _tag: 'ConstraintViolation',
      code: 'CONSTRAINT',
      kind,
    })
  })

  it("reads the type behind MotherDuck's wrapper text", () => {
    expect(
      toDriverError(
        Dialect.DuckDB,
        new Error(
          'Could not connect to database: Invalid Input Error: Invalid Error: Your MotherDuck trial has ended.'
        )
      )
    ).toMatchObject({ _tag: 'DriverFailure', code: 'INVALID_INPUT' })
  })
})
