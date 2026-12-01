import type { ConnectionType } from '@tamery/shared/enums/connection-type'

import { readConnectionString } from './parse-connection-string'

const WINDOWS_DRIVE = /^[a-z]:\//iu

// WARN(security): A file string never has a host: the transports open a file only for an empty host, so no server opens its own disk.
export const databaseFile = {
  connectionString: (
    type: ConnectionType.DuckDB | ConnectionType.SQLite,
    path: string
  ) => {
    const slashed = path.trim().replaceAll('\\', '/')
    const absolute = slashed.startsWith('/') ? slashed : `/${slashed}`
    return `${type}://${absolute.split('/').map(encodeURIComponent).join('/')}`
  },
  path: (connectionString: string) => {
    const database = readConnectionString(connectionString).database.replace(
      /^\/+/u,
      ''
    )
    return WINDOWS_DRIVE.test(database) || database.startsWith('~/')
      ? database
      : `/${database}`
  },
}
