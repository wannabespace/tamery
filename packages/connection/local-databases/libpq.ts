import { homedir } from 'node:os'
import path from 'node:path'

import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { Effect, Schema } from 'effect'
import { Ini } from 'effect/encoding'

import { guessPgpass } from '../guess/host'
import type { Finder } from './local-database'
import { parse, readText, validEntries } from './local-database'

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
    const sections = yield* parse(() => Object.entries(Ini.parse(contents)))
    return validEntries(serviceSchema, sections).map(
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
