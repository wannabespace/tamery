import {
  Dialect,
  getDialect,
  Provider,
} from '@tamery/shared/enums/connection-type'
import type { ConnectionType } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'

import { REFUSALS } from '../engine/errors'
import type { ConnectionString } from './connection-strings'
import type { Connection } from './sync'

// WARN(sync): The engines `loaders.mobile.ts` opens and `mobile` in `apps/app/src/core/catalog/capabilities.ts` lists: change all three together.
const PHONE_DIALECTS = new Set([
  Dialect.ClickHouse,
  Dialect.MySQL,
  Dialect.Postgres,
  Dialect.SQLite,
] as const)

export type PhoneDialect =
  typeof PHONE_DIALECTS extends Set<infer D> ? D : never

export const isPhoneDialect = (dialect: Dialect): dialect is PhoneDialect =>
  (PHONE_DIALECTS as Set<Dialect>).has(dialect)

const REMOTE_SQLITE_PROVIDERS: ReadonlySet<Provider | null> = new Set([
  Provider.CloudflareD1,
  Provider.Turso,
])

export type Availability =
  | { status: 'ready' }
  | { status: 'resolving' }
  | { status: 'needs-password' }
  | { status: 'needs-string' }
  | {
      reason: 'engine' | 'file' | 'private-host' | 'ssh'
      status: 'unsupported'
    }

type AvailabilityConnection = Pick<
  Connection,
  'isPasswordExists' | 'provider' | 'syncType'
> & { type: ConnectionType }

export const getAvailability = (
  connection: AvailabilityConnection,
  string: Pick<
    ConnectionString,
    'isInternal' | 'isPasswordPopulated' | 'missingSecrets' | 'usesSsh'
  > | null
): Availability => {
  const dialect = getDialect(connection.type)

  const onDevice = isPhoneDialect(dialect)

  if (!onDevice && connection.syncType !== SyncType.Cloud) {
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
  if (!onDevice && string.isInternal) {
    return { reason: 'private-host', status: 'unsupported' }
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

export const UNSUPPORTED_DETAILS: Record<
  Extract<Availability, { status: 'unsupported' }>['reason'],
  string
> = {
  engine:
    'This engine does not run on an iPhone yet. Open it on your computer.',
  file: REFUSALS.file,
  'private-host': REFUSALS.privateHost,
  ssh: 'SSH tunnels only open on your computer.',
}
