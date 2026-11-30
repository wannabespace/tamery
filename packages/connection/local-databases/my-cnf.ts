import { homedir } from 'node:os'
import path from 'node:path'

import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { Effect, Schema } from 'effect'
import { Ini } from 'effect/encoding'

import type { Finder } from './local-database'
import { decode, parse, readText } from './local-database'

const clientSchema = Schema.Struct({
  database: Schema.optional(Schema.String),
  host: Schema.optional(Schema.String),
  password: Schema.optional(Schema.String),
  port: Schema.optional(Schema.String),
  user: Schema.optional(Schema.String),
})

const groupSchema = Schema.optional(
  Schema.Record(Schema.String, Schema.Unknown)
)

const groupsSchema = Schema.Struct({ client: groupSchema, mysql: groupSchema })

export const myCnf: Finder = {
  read: Effect.fn(function* readMyCnf(file: string) {
    const contents = yield* readText(file)
    const { client, mysql } = yield* parse(() => Ini.parse(contents)).pipe(
      Effect.flatMap(decode(groupsSchema))
    )
    if (!client && !mysql) {
      return []
    }
    // WARN: [mysql] overrides [client], as in the mysql client.
    const { host = 'localhost', ...rest } = yield* decode(clientSchema)({
      ...client,
      ...mysql,
    })
    return [{ name: '', parts: { ...rest, host, type: ConnectionType.MySQL } }]
  }),
  source: '.my.cnf',
  targets: Effect.sync(() => [path.join(homedir(), '.my.cnf')]),
}
