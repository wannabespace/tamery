import { describe, expect, it, mock } from 'bun:test'

import { encrypt } from '@tamery/shared/crypto/node'

mock.module('./env', () => ({ env: {} }))

const { resolveKeyring } = await import('./utils')

const CURRENT = 'c'.repeat(32)
const ROTATED = 'r'.repeat(32)
const keyring = resolveKeyring(`${CURRENT},${ROTATED}`)

describe('resolveKeyring', () => {
  it('opens text written with a key rotated to the end of the list', () => {
    expect(
      keyring.decrypt(encrypt({ secret: ROTATED, text: 'before rotation' }))
    ).toBe('before rotation')
  })

  it('writes with the first key', () => {
    expect(resolveKeyring(CURRENT).decrypt(keyring.encrypt('after'))).toBe(
      'after'
    )
  })

  it.each([
    ['a key it does not hold', encrypt({ secret: 'x'.repeat(32), text: 'x' })],
    ['malformed ciphertext', 'not:a:ciphertext'],
  ])('fails with only a generic error for %s', (_, encryptedText) => {
    expect(() => keyring.decrypt(encryptedText)).toThrow(
      /^Failed to decrypt text$/u
    )
  })
})
