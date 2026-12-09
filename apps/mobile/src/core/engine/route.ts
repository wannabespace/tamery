import { connectionParts } from '@tamery/connection/connection-parts'
import { SSH_ELSEWHERE } from '@tamery/connection/ssh/params'
import { describeConnectionString } from '@tamery/connection/utils'
import type { ConnectionType } from '@tamery/shared/enums/connection-type'
import { Dialect, getDialect } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'
import { Effect } from 'effect'

import { isPhoneDialect } from '../connection/availability'
import type { PhoneDialect } from '../connection/availability'
import { NotOnPhone, REFUSALS } from './errors'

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
  | { dialect: PhoneDialect; kind: 'device' }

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
  if (isPhoneDialect(dialect)) {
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
