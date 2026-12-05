import { expect, test } from 'bun:test'

import type { TypeCast } from 'mysql2'

import { typeCast } from './client'
import { deprecatedRoundingJsonCast } from './deprecated-json-cast'

const doc =
  '{"int": 9007199254740993, "u": 18446744073709551615, "dbl": 1e20, "over": 1.8446744073709552e19, "dec": 12345678901234567890.0, "f": 1.5}'

const castJson = (cast: TypeCast) =>
  (cast as (field: unknown, next: () => unknown) => unknown)(
    { string: () => doc, type: 'JSON' },
    () => null
  )

test('a json decimal or double past 2^53 stays exact', () => {
  expect(castJson(typeCast)).toEqual({
    dbl: 100_000_000_000_000_000_000n,
    dec: 12_345_678_901_234_567_890n,
    f: 1.5,
    int: 9_007_199_254_740_993n,
    over: 18_446_744_073_709_552_000n,
    u: 18_446_744_073_709_551_615n,
  })
})

test('old clients get a json decimal or double rounded, as mysql2 read it', () => {
  expect(castJson(deprecatedRoundingJsonCast)).toEqual({
    dbl: 1e20,
    dec: 12_345_678_901_234_567_000,
    f: 1.5,
    int: 9_007_199_254_740_993n,
    over: 18_446_744_073_709_552_000,
    u: 18_446_744_073_709_551_615n,
  })
})
