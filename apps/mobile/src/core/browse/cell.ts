export interface Cell {
  kind: 'binary' | 'json' | 'null' | 'text'
  text: string
}

const PREVIEW_LENGTH = 160
const BINARY_PREVIEW_BYTES = 16

const toJson = (value: unknown, space?: number) =>
  JSON.stringify(
    value,
    (_key, item: unknown) =>
      typeof item === 'bigint' ? item.toString() : item,
    space
  )

const parseJsonText = (text: string) => {
  const trimmed = text.trim()
  if (!/^[{[]/u.test(trimmed)) {
    return null
  }
  try {
    return JSON.parse(trimmed) as unknown
  } catch {
    return null
  }
}

export const getCell = (value: unknown): Cell => {
  if (value === null || value === undefined) {
    return { kind: 'null', text: 'NULL' }
  }
  if (value instanceof Uint8Array) {
    return { kind: 'binary', text: `\\x${value.toHex()}` }
  }
  if (value instanceof Date) {
    return { kind: 'text', text: value.toISOString() }
  }
  if (typeof value === 'object') {
    return { kind: 'json', text: toJson(value, 2) }
  }
  const text = String(value)
  const parsed = typeof value === 'string' ? parseJsonText(text) : null
  return parsed === null
    ? { kind: 'text', text }
    : { kind: 'json', text: toJson(parsed, 2) }
}

export const getPreview = ({ kind, text }: Cell) => {
  if (kind === 'binary') {
    return text.length > BINARY_PREVIEW_BYTES * 2 + 2
      ? `${text.slice(0, BINARY_PREVIEW_BYTES * 2 + 2)}…`
      : text
  }
  const line = text.replaceAll(/\s+/gu, ' ')
  return line.length > PREVIEW_LENGTH
    ? `${line.slice(0, PREVIEW_LENGTH)}…`
    : line
}
