export const bytesToHex = (bytes: Uint8Array) =>
  `0x${bytes.toHex().toUpperCase()}`

export const hexToBytes = (hex: string) => Uint8Array.fromHex(hex.slice(2))

// WARN(engine): `JSON.rawJSON` is missing from TypeScript's lib and from Safari before 18.4, where a bigint rounds.
const { rawJSON } = JSON as { rawJSON?: (text: string) => unknown }

const bigintAsNumber = (_key: string, value: unknown) =>
  typeof value === 'bigint'
    ? (rawJSON?.(value.toString()) ?? Number(value))
    : value

/** WARN(engine): Use it, not `JSON.stringify`, for a value from a database: `parseJson` puts bigints in json, where `JSON.stringify` throws. */
export const jsonText = (value: unknown, indent?: number) =>
  JSON.stringify(value, bigintAsNumber, indent)

const INTEGER = /^-?\d+$/u

/** WARN(engine): `JSON.parse` rounds an integer past 2^53, so this keeps one a bigint wherever the engine passes the reviver its source text. */
export const parseJson = (text: string): unknown =>
  JSON.parse(
    text,
    (_key, value: unknown, context?: { readonly source?: string }) =>
      typeof value === 'number' &&
      !Number.isSafeInteger(value) &&
      context?.source !== undefined &&
      INTEGER.test(context.source)
        ? BigInt(context.source)
        : value
  )

const bytesAsHex = (key: string, value: unknown) =>
  value instanceof Uint8Array ? bytesToHex(value) : bigintAsNumber(key, value)

export const valueToText = (value: unknown, indent?: number): string => {
  if (value === null || value === undefined) {
    return ''
  }
  if (value instanceof Uint8Array) {
    return bytesToHex(value)
  }
  if (value instanceof Date) {
    return value.toISOString()
  }
  if (typeof value === 'object') {
    return JSON.stringify(value, bytesAsHex, indent)
  }
  return String(value)
}
