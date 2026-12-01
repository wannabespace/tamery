import { homedir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { Effect, Schema } from 'effect'

import type { Finder } from './local-database'
import { parse, validEntries } from './local-database'

const serverSchema = Schema.Struct({
  host: Schema.NullOr(Schema.String),
  maintenance_db: Schema.NullOr(Schema.String),
  name: Schema.String,
  port: Schema.NullOr(Schema.Number),
  username: Schema.NullOr(Schema.String),
})

export const pgAdmin: Finder = {
  read: (file) =>
    parse(() => {
      using database = new DatabaseSync(file, { readOnly: true })
      return validEntries(
        serverSchema,
        database
          .prepare(
            'SELECT name, host, port, maintenance_db, username FROM server'
          )
          .all()
      ).map((server) => ({
        name: server.name,
        parts: {
          database: server.maintenance_db ?? undefined,
          host: server.host ?? undefined,
          port: server.port?.toString(),
          type: ConnectionType.Postgres,
          user: server.username ?? undefined,
        },
      }))
    }),
  source: 'pgAdmin',
  targets: Effect.sync(() => [path.join(homedir(), '.pgadmin/pgadmin4.db')]),
}
