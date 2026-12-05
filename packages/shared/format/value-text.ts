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

const INTEGER =
  /^(?<sign>-?)(?<whole>\d+)(?:\.(?<fraction>\d*?)0*)?(?:[Ee]\+?(?<exponent>\d{1,3}))?$/u

const integerDigits = (source: string) => {
  const groups = INTEGER.exec(source)?.groups
  const fraction = groups?.fraction ?? ''
  const zeros = Number(groups?.exponent ?? 0) - fraction.length
  return groups && zeros >= 0
    ? `${groups.sign}${groups.whole}${fraction}${'0'.repeat(zeros)}`
    : null
}

/** WARN(engine): `JSON.parse` rounds an integer past 2^53, so this keeps one a bigint wherever the engine passes the reviver its source text. */
export const parseJson = (
  text: string,
  digitsOf: (source: string) => string | null = integerDigits
): unknown =>
  JSON.parse(
    text,
    (_key, value: unknown, context?: { readonly source?: string }) => {
      const digits =
        typeof value === 'number' &&
        !Number.isSafeInteger(value) &&
        context?.source !== undefined
          ? digitsOf(context.source)
          : null
      return digits === null ? value : BigInt(digits)
    }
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
