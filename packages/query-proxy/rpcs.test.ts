import { expect, test } from 'bun:test'

import { Dialect } from '@tamery/shared/enums/connection-type'

import { legacyRows } from './rpcs'

const big = 9_007_199_254_740_993n

// WARN(deprecated): Tests 0.x legacy rows; remove after 2027-01.
test('old clients get a big json integer as main sent it', () => {
  expect(legacyRows([[big, { n: [big] }]], Dialect.Postgres)).toEqual([
    [Number(big), { n: [Number(big)] }],
  ])
  expect(legacyRows([[big, { n: [big] }]], Dialect.MySQL)).toEqual([
    [big.toString(), { n: [big.toString()] }],
  ])
})

test('a bigint a driver reads natively stays a bigint', () => {
  expect(legacyRows([[big]], Dialect.SQLite)).toEqual([[big]])
})
