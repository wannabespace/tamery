import { homedir } from 'node:os'
import path from 'node:path'

import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { Effect, Schema } from 'effect'
import ini from 'ini'

import type { Finder } from './local-database'
import { decode, parse, readText } from './local-database'

const clientSchema = Schema.Struct({
  database: Schema.optional(Schema.String),
  host: Schema.optional(Schema.String),
  password: Schema.optional(Schema.String),
  port: Schema.optional(Schema.String),
  user: Schema.optional(Schema.String),
})

export const myCnf: Finder = {
  read: Effect.fn(function* readMyCnf(file: string) {
    const contents = yield* readText(file)
    const { client, mysql } = yield* parse(() => ini.parse(contents))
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
