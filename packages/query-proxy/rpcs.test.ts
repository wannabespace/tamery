import { expect, test } from 'bun:test'

import { parseMysqlJson } from '@tamery/connection/dialects/mysql/client'
import { Dialect } from '@tamery/shared/enums/connection-type'

import { legacyRows } from './rpcs'

const big = 9_007_199_254_740_993n

test('old clients get a big json integer as main sent it', () => {
  expect(legacyRows([[big, { n: [big] }]], Dialect.Postgres)).toEqual([
    [Number(big), { n: [Number(big)] }],
  ])
  expect(legacyRows([[big, { n: [big] }]], Dialect.MySQL)).toEqual([
    [big.toString(), { n: [big.toString()] }],
  ])
})

test('old clients get a MySQL json double or decimal as main sent it', () => {
  const doc = parseMysqlJson(
    '{"int": 9007199254740993, "u": 18446744073709551615, "dbl": 1e20, "over": 1.8446744073709552e19, "dec": 12345678901234567890.0, "f": 1.5}'
  )
  expect(doc).toEqual({
    dbl: 1e20,
    dec: 12_345_678_901_234_567_000,
    f: 1.5,
    int: 9_007_199_254_740_993n,
    over: 18_446_744_073_709_552_000,
    u: 18_446_744_073_709_551_615n,
  })
  expect(legacyRows([[doc]], Dialect.MySQL)).toEqual([
    [
      {
        dbl: 1e20,
        dec: 12_345_678_901_234_567_000,
        f: 1.5,
        int: '9007199254740993',
        over: 18_446_744_073_709_552_000,
        u: '18446744073709551615',
      },
    ],
  ])
})

test('a bigint a driver reads natively stays a bigint', () => {
  expect(legacyRows([[big]], Dialect.SQLite)).toEqual([[big]])
})
