import { expect, test } from 'bun:test'

import {
  bytesToHex,
  hexToBytes,
  jsonText,
  parseJson,
  valueToText,
} from './value-text'

test('json integers past 2^53 round-trip exactly', () => {
  const text =
    '{"big":12345678901234567890,"neg":-9007199254740993,"f":1.5,"n":1}'
  const value = parseJson(text)
  expect(value).toEqual({
    big: 12_345_678_901_234_567_890n,
    f: 1.5,
    n: 1,
    neg: -9_007_199_254_740_993n,
  })
  expect(jsonText(value)).toBe(text)
  expect(valueToText(value)).toBe(text)
})

test('json integers past 2^53 written with a fraction or exponent stay exact', () => {
  expect(
    parseJson(
      '[9007199254740993.0, 9.007199254740993e15, 1.5e300, 1.5, 1e-400]'
    )
  ).toEqual([
    9_007_199_254_740_993n,
    9_007_199_254_740_993n,
    15n * 10n ** 299n,
    1.5,
    0,
  ])
})

test('bytes round-trip through hex', () => {
  const bytes = new Uint8Array([0xde, 0xad, 0x00, 0x0f])
  expect(bytesToHex(bytes)).toBe('0xDEAD000F')
  expect(hexToBytes(bytesToHex(bytes))).toEqual(bytes)
})

test('bytes read as hex, alone and nested', () => {
  const bytes = new Uint8Array([0xbe, 0xef])
  expect(valueToText(bytes)).toBe('0xBEEF')
  expect(valueToText([{ data: bytes }])).toBe('[{"data":"0xBEEF"}]')
})

test('null, dates and scalars read as plain text', () => {
  expect(valueToText(null)).toBe('')
  expect(valueToText(new Date(0))).toBe('1970-01-01T00:00:00.000Z')
  expect(valueToText(10n)).toBe('10')
})
