import { createDecipheriv } from 'node:crypto'
import { homedir } from 'node:os'
import path from 'node:path'

import { Effect, Option, Schema } from 'effect'

import { getConnectionType } from '../connection-parts'
import { appDataDir } from './app-data'
import type { Finder } from './local-database'
import {
  decode,
  parse,
  readBytes,
  readText,
  validEntries,
} from './local-database'

const DATA_SOURCES = 'workspace6/General/.dbeaver/data-sources.json'
const CREDENTIALS = 'workspace6/General/.dbeaver/credentials-config.json'

const CREDENTIALS_KEY = Buffer.from('babb4a9f774ab853c96c2d653dfe544a', 'hex')
const IV_BYTES = 16

const DATA_DIRS = [
  path.join(homedir(), 'Library/DBeaverData'),
  path.join(homedir(), '.local/share/DBeaverData'),
  path.join(appDataDir(), 'DBeaverData'),
]

const dataSourcesSchema = Schema.Struct({
  connections: Schema.Record(Schema.String, Schema.Unknown),
})

const connectionSchema = Schema.Tuple([
  Schema.String,
  Schema.Struct({
    configuration: Schema.Struct({
      database: Schema.optional(Schema.String),
      host: Schema.optional(Schema.String),
      port: Schema.optional(Schema.Union([Schema.String, Schema.Number])),
      user: Schema.optional(Schema.String),
    }),
    driver: Schema.optional(Schema.String),
    name: Schema.String,
    provider: Schema.String,
  }),
])

const credentialsSchema = Schema.Record(
  Schema.String,
  Schema.Struct({
    '#connection': Schema.optional(
      Schema.Struct({
        password: Schema.optional(Schema.String),
        user: Schema.optional(Schema.String),
      })
    ),
  })
)

export const dbeaver: Finder = {
  read: Effect.fn(function* readDbeaver(dataDir: string) {
    const { connections } = yield* readText(
      path.join(dataDir, DATA_SOURCES)
    ).pipe(
      Effect.andThen((contents) => parse(() => JSON.parse(contents))),
      Effect.andThen(decode(dataSourcesSchema))
    )
    const credentials = yield* readBytes(path.join(dataDir, CREDENTIALS)).pipe(
      Effect.andThen((file) =>
        parse(() => {
          const decipher = createDecipheriv(
            'aes-128-cbc',
            CREDENTIALS_KEY,
            file.subarray(0, IV_BYTES)
          )
          return JSON.parse(
            Buffer.concat([
              decipher.update(file.subarray(IV_BYTES)),
              decipher.final(),
            ]).toString('utf-8')
          )
        })
      ),
      Effect.andThen(decode(credentialsSchema)),
      Effect.option
    )
    return validEntries(connectionSchema, Object.entries(connections)).map(
      ([id, { configuration, driver, name, provider }]) => {
        const saved = Option.getOrUndefined(credentials)?.[id]?.['#connection']
        return {
          name,
          parts: {
            database: configuration.database,
            host: configuration.host,
            password: saved?.password,
            port: String(configuration.port ?? ''),
            type:
              (driver === undefined ? null : getConnectionType(driver)) ??
              getConnectionType(provider),
            user: saved?.user ?? configuration.user,
          },
        }
      }
    )
  }),
  source: 'DBeaver',
  targets: Effect.succeed(DATA_DIRS),
}
