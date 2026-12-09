import { connectionParts } from '@tamery/connection/connection-parts'
import { SSH_ELSEWHERE } from '@tamery/connection/ssh/params'
import { describeConnectionString } from '@tamery/connection/utils'
import type { ConnectionType } from '@tamery/shared/enums/connection-type'
import { Dialect, getDialect } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'
import { Effect } from 'effect'

import { NotOnPhone } from './errors'

// WARN(sync): Same list as `loaders.mobile.ts`, `mobile` in `capabilities.ts` and `PHONE_DIALECTS` in `core/connection/availability.ts`.
const DEVICE_DIALECTS = new Set([
  Dialect.ClickHouse,
  Dialect.MySQL,
  Dialect.Postgres,
  Dialect.SQLite,
] as const)

type DeviceDialect = typeof DEVICE_DIALECTS extends Set<infer D> ? D : never

const isDeviceDialect = (dialect: Dialect): dialect is DeviceDialect =>
  (DEVICE_DIALECTS as Set<Dialect>).has(dialect)

const FILE_DIALECTS: ReadonlySet<Dialect> = new Set([
  Dialect.DuckDB,
  Dialect.SQLite,
])

export interface RouteInput {
  connectionString: string
  syncType: SyncType
  type: ConnectionType
}

export type Route =
  | { dialect: Dialect; kind: 'cloud-proxy' }
  | { dialect: DeviceDialect; kind: 'device' }

const REFUSALS = {
  file: 'A database file only opens on your computer.',
  notSynced:
    'Only the name of this connection syncs, so the cloud cannot open it. Open it on your computer.',
  privateHost:
    'Tamery Cloud cannot reach a host on a private network. Open this connection on your computer.',
}

const refuse = (reason: NotOnPhone['reason'], message: string) =>
  Effect.fail(new NotOnPhone({ message, reason }))

// WARN(security): Only a Full connection on a public host reaches the cloud proxy, as on the web: the phone never sends it a string.
export const getRoute = Effect.fn(function* getRoute({
  connectionString,
  syncType,
  type,
}: RouteInput) {
  const dialect = getDialect(type)
  const { isInternal, usesSsh } = describeConnectionString(connectionString)
  if (usesSsh) {
    return yield* refuse('ssh', SSH_ELSEWHERE)
  }
  const { host } = connectionParts.parse(connectionString)
  if (!host && FILE_DIALECTS.has(dialect)) {
    return yield* refuse('file', REFUSALS.file)
  }
  if (isDeviceDialect(dialect)) {
    return { dialect, kind: 'device' } satisfies Route
  }
  if (syncType !== SyncType.Cloud) {
    return yield* refuse('not-synced', REFUSALS.notSynced)
  }
  if (isInternal) {
    return yield* refuse('private-host', REFUSALS.privateHost)
  }
  return { dialect, kind: 'cloud-proxy' } satisfies Route
})
