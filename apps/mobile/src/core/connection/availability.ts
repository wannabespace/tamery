import {
  Dialect,
  getDialect,
  Provider,
} from '@tamery/shared/enums/connection-type'
import type { ConnectionType } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'

import type { ConnectionString } from './connection-strings'
import type { Connection } from './sync'

// WARN(sync): The engines `loaders.mobile.ts` opens and `mobile` in `apps/app/src/core/catalog/capabilities.ts` lists: change all three together.
const PHONE_DIALECTS: ReadonlySet<Dialect> = new Set([
  Dialect.ClickHouse,
  Dialect.MySQL,
  Dialect.Postgres,
  Dialect.SQLite,
])

const REMOTE_SQLITE_PROVIDERS: ReadonlySet<Provider | null> = new Set([
  Provider.CloudflareD1,
  Provider.Turso,
])

export type Availability =
  | { status: 'ready' }
  | { status: 'resolving' }
  | { status: 'needs-password' }
  | { status: 'needs-string' }
  | { reason: 'engine' | 'file' | 'ssh'; status: 'unsupported' }

type AvailabilityConnection = Pick<
  Connection,
  'isPasswordExists' | 'provider' | 'syncType'
> & { type: ConnectionType }

export const getAvailability = (
  connection: AvailabilityConnection,
  string: Pick<
    ConnectionString,
    'isPasswordPopulated' | 'missingSecrets' | 'usesSsh'
  > | null
): Availability => {
  const dialect = getDialect(connection.type)

  if (!PHONE_DIALECTS.has(dialect)) {
    return { reason: 'engine', status: 'unsupported' }
  }
  if (
    dialect === Dialect.SQLite &&
    !REMOTE_SQLITE_PROVIDERS.has(connection.provider)
  ) {
    return { reason: 'file', status: 'unsupported' }
  }
  if (string?.usesSsh) {
    return { reason: 'ssh', status: 'unsupported' }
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

export const AVAILABILITY_LABELS: Record<
  Availability['status'],
  { detail: string; label: string }
> = {
  'needs-password': {
    detail: 'Enter the password to open this connection on this iPhone.',
    label: 'Needs password',
  },
  'needs-string': {
    detail:
      'Only the name of this connection syncs. Enter its connection string on this iPhone to open it.',
    label: 'Needs details',
  },
  ready: {
    detail: 'You can open this connection on this iPhone.',
    label: 'Ready',
  },
  resolving: {
    detail: 'Tamery is fetching this connection to this iPhone.',
    label: 'Syncing',
  },
  unsupported: {
    detail: 'This iPhone cannot open this connection.',
    label: 'Not on iPhone',
  },
}

export const UNSUPPORTED_DETAILS: Record<
  Extract<Availability, { status: 'unsupported' }>['reason'],
  string
> = {
  engine:
    'This engine does not run on an iPhone yet. Open it on your computer.',
  file: 'A database file only opens on your computer.',
  ssh: 'SSH tunnels only open on your computer.',
}
