import fs from 'node:fs'
import os from 'node:os'

import { Result } from 'effect'

import { databaseFile } from './database-file'

export const localPath = {
  expand: (file: string) => file.replace(/^~(?=$|\/)/u, os.homedir()),
  // WARN(security): The machine's confinement checks this resolved path and both drivers open it; resolving `..` by text would open another file.
  getDatabaseFile: (connectionString: string) =>
    Result.try(() =>
      fs.realpathSync.native(
        localPath.expand(databaseFile.path(connectionString))
      )
    ).pipe(Result.getOrNull),
}
