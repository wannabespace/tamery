import { homedir } from 'node:os'
import path from 'node:path'

import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { type } from 'arktype'
import { Effect } from 'effect'
import ini from 'ini'

import type { Finder } from './local-database'
import { parse, readText } from './local-database'

const clientSchema = type({
  'database?': 'string',
  'host?': 'string',
  'password?': 'string',
  'port?': 'string',
  'user?': 'string',
})

export const myCnf: Finder = {
  read: Effect.fn(function* readMyCnf(file: string) {
    const contents = yield* readText(file)
    const { client, mysql } = yield* parse(() => ini.parse(contents))
    if (!client && !mysql) {
      return []
    }
    // WARN: [mysql] overrides [client], as in the mysql client.
    const { host = 'localhost', ...rest } = yield* parse(() =>
      clientSchema.assert({ ...client, ...mysql })
    )
    return [{ name: '', parts: { ...rest, host, type: ConnectionType.MySQL } }]
  }),
  source: '.my.cnf',
  targets: Effect.sync(() => [path.join(homedir(), '.my.cnf')]),
}
