import { homedir } from 'node:os'
import path from 'node:path'

import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { type } from 'arktype'
import { Effect } from 'effect'
import ini from 'ini'

import { guessPgpass } from '../guess/host'
import type { Finder } from './local-database'
import { parse, readText, validEntries } from './local-database'

const serviceSchema = type([
  'string',
  {
    '[string]': 'string',
    'dbname?': 'string',
    'host?': 'string',
    'password?': 'string',
    'port?': 'string',
    'user?': 'string',
  },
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
    const sections = yield* parse(() => Object.entries(ini.parse(contents)))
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
