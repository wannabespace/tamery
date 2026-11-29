import { constants, DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'

import { localPath } from '../../../local-path'

// oxlint-disable-next-line tamery/no-comments
// `diagnose-sqlite` matches this message.
const MISSING_FILE = 'unable to open database file'

// oxlint-disable-next-line tamery/no-comments
// The driver waits for a lock synchronously, blocking the whole desktop database process, so keep this short.
const BUSY_TIMEOUT_MS = 2000

let isConfined = false

// oxlint-disable-next-line tamery/no-comments
// Security: `ATTACH` and `VACUUM INTO` would reach other files; a plain `VACUUM` names none, so it still runs.
export const confineSqliteFiles = () => {
  isConfined = true
}

// oxlint-disable-next-line tamery/no-comments
// `mode=rw` fails on a missing file instead of creating an empty database at a mistyped path.
export const openDatabase = (connectionString: string) => {
  const file = localPath.getDatabaseFile(connectionString)
  if (!file) {
    throw new Error(MISSING_FILE)
  }
  const url = pathToFileURL(file)
  url.searchParams.set('mode', 'rw')
  const database = new DatabaseSync(url, { timeout: BUSY_TIMEOUT_MS })
  if (isConfined) {
    database.setAuthorizer((action, attached) =>
      action === constants.SQLITE_ATTACH && attached !== ''
        ? constants.SQLITE_DENY
        : constants.SQLITE_OK
    )
  }
  return database
}
