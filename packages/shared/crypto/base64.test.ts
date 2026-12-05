import { describe, expect, it } from 'bun:test'

import { b64UrlEncode, base64ToBytes, bytesToBase64 } from './base64'

const roundTrip = (input: string) =>
  new TextDecoder().decode(
    base64ToBytes(bytesToBase64(new TextEncoder().encode(input)))
  )

describe('bytesToBase64 / base64ToBytes', () => {
  it('encodes and decodes basic ASCII correctly', () => {
    expect(bytesToBase64(new TextEncoder().encode('hello world'))).toBe(
      'aGVsbG8gd29ybGQ='
    )
    expect(roundTrip('hello world')).toBe('hello world')
  })

  it('works with unicode characters', () => {
    expect(roundTrip('こんにちは世界🌏')).toBe('こんにちは世界🌏')
  })

  it('works with empty string', () => {
    expect(roundTrip('')).toBe('')
  })

  it('preserves null chars and binary-like values', () => {
    expect(roundTrip('\u0000abc\u0001\u0002')).toBe('\u0000abc\u0001\u0002')
  })

  it('decodes unpadded and whitespace-separated input', () => {
    expect(base64ToBytes('aGVs bG8')).toEqual(new TextEncoder().encode('hello'))
  })
})

describe('b64UrlEncode', () => {
  it('keeps the sign-in challenge bytes of earlier releases', () => {
    expect(b64UrlEncode(new Uint8Array([0, 127, 128, 255, 250, 1]))).toBe(
      'AH_CgMO_w7oB'
    )
  })
})
