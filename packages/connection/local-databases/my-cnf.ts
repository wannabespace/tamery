import { homedir } from 'node:os'
import path from 'node:path'

import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { Effect, Schema } from 'effect'

import type { Finder } from './local-database'
import { decode, readText } from './local-database'

const clientSchema = Schema.Struct({
  database: Schema.optional(Schema.String),
  host: Schema.optional(Schema.String),
  password: Schema.optional(Schema.String),
  port: Schema.optional(Schema.String),
  user: Schema.optional(Schema.String),
})

const GROUPS = new Set(['client', 'mysql'])

const GROUP = /^\[(?<name>[^\]]*)\]/u

const SKIPPED = /^[!#;]/u

const ESCAPES: Record<string, string> = {
  '"': '"',
  "'": "'",
  '\\': '\\',
  b: '\b',
  n: '\n',
  r: '\r',
  s: ' ',
  t: '\t',
}

const withoutComment = (line: string) => {
  let quote: string | null = null
  for (let index = 0; index < line.length; index += 1) {
    const char = line.charAt(index)
    if (quote && char === '\\') {
      index += 1
    } else if (quote && char === quote) {
      quote = null
    } else if (!quote && (char === '"' || char === "'")) {
      quote = char
    } else if (!quote && char === '#') {
      return line.slice(0, index)
    }
  }
  return line
}

const unquote = (value: string) => {
  const quoted =
    value.length > 1 &&
    (value[0] === '"' || value[0] === "'") &&
    value.at(-1) === value[0]
  return (quoted ? value.slice(1, -1) : value).replaceAll(
    /\\(?<char>.)/gu,
    (escape, char: string) => ESCAPES[char] ?? escape
  )
}

// WARN: MySQL's rules, not INI: # outside quotes ends a line, ; mid-line and the words true/false/null are part of a value, escapes follow MySQL, and a later option wins across [client] and [mysql], as in the mysql client.
const readOptions = (contents: string) => {
  const options = new Map<string, string | true>()
  let group: string | null = null
  for (const line of contents.split('\n').map((raw) => raw.trim())) {
    if (line.startsWith('[')) {
      group = GROUP.exec(line)?.groups?.name?.trimEnd().toLowerCase() ?? null
    } else if (line && group && GROUPS.has(group) && !SKIPPED.test(line)) {
      const option = withoutComment(line)
      const equals = option.indexOf('=')
      if (equals === -1) {
        options.set(option.trimEnd(), true)
      } else {
        options.set(
          option.slice(0, equals).trimEnd(),
          unquote(option.slice(equals + 1).trim())
        )
      }
    }
  }
  return options
}

export const myCnf: Finder = {
  read: Effect.fn(function* readMyCnf(file: string) {
    const options = readOptions(yield* readText(file))
    if (options.size === 0) {
      return []
    }
    const { host = 'localhost', ...rest } = yield* decode(clientSchema)(
      Object.fromEntries(options)
    )
    return [{ name: '', parts: { ...rest, host, type: ConnectionType.MySQL } }]
  }),
  source: '.my.cnf',
  targets: Effect.sync(() => [path.join(homedir(), '.my.cnf')]),
}
