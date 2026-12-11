import { sha256 } from '@noble/hashes/sha2.js'
import { randomBytes } from '@noble/hashes/utils.js'

import { b64UrlEncode } from '../crypto/base64'

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const CODE_LENGTH = 8
const UNBIASED_BELOW = 256 - (256 % CODE_ALPHABET.length)

const formatCode = (bytes: readonly number[]) => {
  const code = bytes
    .slice(0, CODE_LENGTH)
    .map((byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length])
    .join('')
  return `${code.slice(0, 4)}-${code.slice(4)}`
}

export const challenge = {
  generateCode: (verifier: string) =>
    b64UrlEncode(sha256(new TextEncoder().encode(verifier))),
  generateVerifier: () => b64UrlEncode(randomBytes(32)),
  /** WARN(security): Takes at least 64 bytes: rejection sampling drops about one byte in 32. */
  getUnbiasedCode: (bytes: Uint8Array) =>
    formatCode([...bytes].filter((byte) => byte < UNBIASED_BELOW)),
  getUserCode: (codeChallenge: string) =>
    formatCode([...sha256(new TextEncoder().encode(codeChallenge))]),
}
