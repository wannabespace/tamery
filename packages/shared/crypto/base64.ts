import { Base64, Base64Url } from 'effect/encoding'

const toCodePoint = (char: string) => {
  const code = char.codePointAt(0)
  if (code === undefined) {
    throw new Error('Invalid base64 character')
  }
  return code
}

export const bytesToBase64 = (bytes: Uint8Array) => Base64.encode(bytes)

// WARN(engine): `atob` also accepts unpadded input and ASCII whitespace; Effect's `Base64.decode` rejects both.
export const base64ToBytes = (base64: string) =>
  Uint8Array.from(atob(base64), toCodePoint)

// WARN(contract): Base64url of each byte's UTF-8 as a char, not of the bytes: every CLI release sends sign-in challenges made this way.
export const b64UrlEncode = (buf: Uint8Array) =>
  Base64Url.encode(String.fromCodePoint(...buf))
