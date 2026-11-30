import { homedir } from 'node:os'
import path from 'node:path'

import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { Effect, Schema } from 'effect'

import { guessPgpass } from '../guess/host'
import type { Finder } from './local-database'
import { readText, validEntries } from './local-database'

const SECTION = /^\[(?<name>[^\]]*)\]/u

const SETTING = /^(?<key>[^=\s]+)=(?<value>.*)$/u

const serviceSchema = Schema.Tuple([
  Schema.String,
  Schema.StructWithRest(
    Schema.Struct({
      dbname: Schema.optional(Schema.String),
      host: Schema.optional(Schema.String),
      password: Schema.optional(Schema.String),
      port: Schema.optional(Schema.String),
      user: Schema.optional(Schema.String),
    }),
    [Schema.Record(Schema.String, Schema.String)]
  ),
])

// WARN: libpq's rules, not INI: only a line starting with # is a comment, a value runs verbatim to the end of its line, the first service or key of a name wins, and a line libpq rejects (no =, spaces around it) drops its service.
const readServices = (contents: string) => {
  const services = new Map<string, string[]>()
  let lines: string[] = []
  for (const line of contents.split('\n').map((raw) => raw.trim())) {
    if (line.startsWith('[')) {
      const name = SECTION.exec(line)?.groups?.name
      lines = []
      if (name !== undefined && !services.has(name)) {
        services.set(name, lines)
      }
    } else if (line && !line.startsWith('#')) {
      lines.push(line)
    }
  }
  return [...services].flatMap(([name, serviceLines]) => {
    const settings = serviceLines.map((line) => SETTING.exec(line)?.groups)
    return settings.every((setting) => setting !== undefined)
      ? [
          [
            name,
            Object.fromEntries(
              settings.toReversed().map(({ key, value }) => [key, value])
            ),
          ],
        ]
      : []
  })
}

export const pgpass: Finder = {
  read: Effect.fn(function* readPgpass(file: string) {
    const pgpassFile = yield* readText(file)
    return pgpassFile
      .split('\n')
      .filter((line) => !line.startsWith('#'))
      .flatMap((line) => {
        const guess = guessPgpass(line)
        return guess ? [{ name: '', parts: guess.parts }] : []
      })
  }),
  source: '.pgpass',
  targets: Effect.sync(() => [
    process.env.PGPASSFILE ?? path.join(homedir(), '.pgpass'),
  ]),
}

export const pgService: Finder = {
  read: Effect.fn(function* readPgService(file: string) {
    const contents = yield* readText(file)
    return validEntries(serviceSchema, readServices(contents)).map(
      ([name, { dbname, host = 'localhost', password, port, user }]) => ({
        name,
        parts: {
          database: dbname,
          host,
          password,
          port,
          type: ConnectionType.Postgres,
          user,
        },
      })
    )
  }),
  source: 'pg_service.conf',
  targets: Effect.sync(() => [
    process.env.PGSERVICEFILE ?? path.join(homedir(), '.pg_service.conf'),
  ]),
}
