import { sha256 } from '@noble/hashes/sha2.js'
import { randomBytes } from '@noble/hashes/utils.js'

import { b64UrlEncode } from '../crypto/base64'

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const UNBIASED_BELOW = 256 - (256 % CODE_ALPHABET.length)

const formatCode = (
  bytes: readonly number[],
  { groups, size }: { groups: number; size: number }
) =>
  Array.from({ length: groups }, (_, group) =>
    bytes
      .slice(group * size, (group + 1) * size)
      .map((byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length])
      .join('')
  ).join('-')

export const challenge = {
  generateCode: (verifier: string) =>
    b64UrlEncode(sha256(new TextEncoder().encode(verifier))),
  generateVerifier: () => b64UrlEncode(randomBytes(32)),
  /** WARN(security): Three groups of three, unlike `getUserCode`, so no sign-in or direct pairing code passes for it; needs 64 bytes, as rejection drops one in 32. */
  getLinkCode: (bytes: Uint8Array) =>
    formatCode(
      [...bytes].filter((byte) => byte < UNBIASED_BELOW),
      { groups: 3, size: 3 }
    ),
  getUserCode: (codeChallenge: string) =>
    formatCode([...sha256(new TextEncoder().encode(codeChallenge))], {
      groups: 2,
      size: 4,
    }),
}
