import type { ConnectionString } from '@tamery/connection/local-strings'
import {
  Dialect,
  getDialect,
  isPhoneDialect,
} from '@tamery/shared/enums/connection-type'
import type { ConnectionType } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'

import type { NotOnPhone } from '../engine/errors'
import type { RunsOn } from '../machine/runs-on'
import type { Connection } from './sync'

const FILE_DIALECTS: ReadonlySet<Dialect> = new Set([
  Dialect.DuckDB,
  Dialect.SQLite,
])

export type Availability =
  | { status: 'ready' }
  | { status: 'resolving' }
  | { status: 'needs-password' }
  | { status: 'needs-string' }
  | { status: 'needs-machine' }
  | { reason: NotOnPhone['reason']; status: 'unsupported' }

type AvailabilityConnection = Pick<
  Connection,
  'isPasswordExists' | 'provider' | 'syncType'
> & { type: ConnectionType }

type DescribedString = Pick<
  ConnectionString,
  'isFile' | 'isInternal' | 'usesSsh'
>

// WARN(security): Only a Full connection on a public host reaches the cloud proxy, as on the web: the phone never sends it a string.
export const getRefusal = (
  { syncType, type }: Pick<AvailabilityConnection, 'syncType' | 'type'>,
  { isFile, isInternal, usesSsh }: DescribedString
): NotOnPhone['reason'] | null => {
  const dialect = getDialect(type)
  if (usesSsh) {
    return 'ssh'
  }
  if (isFile && FILE_DIALECTS.has(dialect)) {
    return 'file'
  }
  if (isPhoneDialect(dialect)) {
    return null
  }
  if (syncType !== SyncType.Cloud) {
    return 'engine'
  }
  return isInternal ? 'private-host' : null
}

export const getAvailability = (
  connection: AvailabilityConnection,
  string: Pick<
    ConnectionString,
    | 'isFile'
    | 'isInternal'
    | 'isPasswordPopulated'
    | 'missingSecrets'
    | 'usesSsh'
  > | null,
  runsOn: RunsOn
): Availability => {
  if (runsOn.kind === 'unknown') {
    return { status: 'resolving' }
  }
  // WARN(security): A connection that runs on a machine goes there by id: the machine opens it with its own string, never this iPhone's.
  if (runsOn.kind === 'machine') {
    return runsOn.pairing ? { status: 'ready' } : { status: 'needs-machine' }
  }
  // WARN(security): Without a string, a file engine no provider hosts is taken for a file; a string decides by its host.
  const reason = getRefusal(
    connection,
    string ?? {
      isFile: connection.provider === null,
      isInternal: false,
      usesSsh: false,
    }
  )
  if (reason) {
    return { reason, status: 'unsupported' }
  }
  if (!string) {
    return connection.syncType === SyncType.CloudWithoutConnectionString
      ? { status: 'needs-string' }
      : { status: 'resolving' }
  }
  if (connection.isPasswordExists && !string.isPasswordPopulated) {
    return { status: 'needs-password' }
  }
  if (string.missingSecrets.length > 0) {
    return { status: 'needs-string' }
  }
  return { status: 'ready' }
}

/** WARN(security): A connection that runs on a machine, or whose Runs on is not known yet, never fetches its string to this iPhone. */
export const canResolve = (
  connection: AvailabilityConnection,
  runsOn: RunsOn
) =>
  runsOn.kind === 'phone' &&
  connection.syncType !== SyncType.CloudWithoutConnectionString &&
  getAvailability(connection, null, runsOn).status !== 'unsupported'

export const AVAILABILITY_LABELS: Record<
  Availability['status'],
  {
    detail: string
    label: string
    tone: 'mutedForeground' | 'success' | 'warning'
  }
> = {
  'needs-password': {
    detail: 'Enter the password to open this connection on this iPhone.',
    label: 'Needs password',
    tone: 'warning',
  },
  'needs-machine': {
    detail:
      'This connection runs on one of your computers. Connect this iPhone to that machine in Settings → Machines.',
    label: 'Connect machine',
    tone: 'warning',
  },
  'needs-string': {
    detail:
      'Only the name of this connection syncs. Enter its connection string on this iPhone to open it.',
    label: 'Needs details',
    tone: 'warning',
  },
  ready: {
    detail: 'You can open this connection on this iPhone.',
    label: 'Ready',
    tone: 'success',
  },
  resolving: {
    detail: 'Tamery is fetching this connection to this iPhone.',
    label: 'Syncing',
    tone: 'mutedForeground',
  },
  unsupported: {
    detail: 'This iPhone cannot open this connection.',
    label: 'Not on iPhone',
    tone: 'mutedForeground',
  },
}
