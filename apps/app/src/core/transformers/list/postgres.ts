import { jsonText, parseJson } from '@tamery/shared/value-text'

import type { Column } from '~/core/table/cell/utils'
import type { ValueTransformer } from '~/core/transformers/value-transformer'
import { getDisplayValue } from '~/core/transformers/value-transformer'

import { parseToArray } from './parse'

const PG_ARRAY_LITERAL_RE = /^\{.*\}$/u
const PG_ARRAY_ELEMENT_RE = /"(?:[^"\\]|\\.)*"|[^,]+/gu
const PG_UNESCAPE_RE = /\\(?<char>.)/gu
const PG_NEEDS_QUOTING_RE = /[{},"\\\s]/u
const BACKSLASH_RE = /\\/gu
const DOUBLE_QUOTE_RE = /"/gu

const parsePgArrayLiteral = (value: string): string[] | undefined => {
  if (!PG_ARRAY_LITERAL_RE.test(value)) {
    return undefined
  }

  const inner = value.slice(1, -1)
  if (inner === '') {
    return []
  }

  return Array.from(inner.matchAll(PG_ARRAY_ELEMENT_RE), ([m]) =>
    m[0] === '"' ? m.slice(1, -1).replaceAll(PG_UNESCAPE_RE, '$1') : m.trim()
  )
}

const tryParseJson = (value: string) => {
  try {
    return parseJson(value)
  } catch {
    return null
  }
}

export const toPgArrayLiteral = (items: string[], separator = ','): string => {
  const escaped = items.map((item) => {
    if (item === '') {
      return '""'
    }

    if (PG_NEEDS_QUOTING_RE.test(item) || item.toUpperCase() === 'NULL') {
      const quoted = item
        .replaceAll(BACKSLASH_RE, '\\\\')
        .replaceAll(DOUBLE_QUOTE_RE, '\\"')
      return `"${quoted}"`
    }

    return item
  })

  return `{${escaped.join(separator)}}`
}

export const createPostgresListTransformer = (
  column: Column
): ValueTransformer<string[]> => {
  const isEnum = !!column.enumName && !!column.availableValues
  return {
    fromConnection: (value) => ({
      toRaw: () => {
        if (isEnum && typeof value === 'string') {
          return value
        }
        if (value === null) {
          return ''
        }
        return jsonText(value)
      },
      toUI: () => {
        if (isEnum && typeof value === 'string') {
          return parseToArray(value, parsePgArrayLiteral)
        }

        return []
      },
    }),
    toConnection: {
      fromRaw: (value) => {
        if (isEnum) {
          return value
        }

        if (Array.isArray(value)) {
          return value.map(String)
        }

        if (value === 'null') {
          throw new Error('Press set null button to clear the value')
        }

        if (typeof value !== 'string') {
          throw new TypeError('Invalid array value')
        }

        const parsed = tryParseJson(value)
        // WARN(contract): A string is Postgres array text, which the driver keeps for a json[] it cannot read as one-dimensional json.
        if (Array.isArray(parsed) || typeof parsed === 'string') {
          return parsed
        }
        throw new Error('Invalid JSON array format')
      },
      fromUI: (value) => {
        if (isEnum) {
          return toPgArrayLiteral(value)
        }

        throw new Error('Invalid array value')
      },
    },
    toDisplay: getDisplayValue,
  }
}
