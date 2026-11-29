import type { ConnectionType } from '@tamery/shared/enums/connection-type'

import { readConnectionString } from './parse-connection-string'

const WINDOWS_DRIVE = /^[a-z]:\//iu

// oxlint-disable-next-line tamery/no-comments
// Security: a file string never has a host. The proxy refuses an empty host and the executor any other, so no server opens a file on its own disk.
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
