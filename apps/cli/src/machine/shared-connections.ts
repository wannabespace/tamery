import fs from 'node:fs'
import path from 'node:path'

import { configFiles } from '../config-files'

/** WARN(security): Only the owner writes this list, on the machine or from a paired app of theirs; Tamery's word never adds to it. */
export const sharedConnectionsIn = (dir: string) => ({
  list: () =>
    fs.existsSync(dir)
      ? fs
          .readdirSync(dir)
          .flatMap((name) =>
            name.endsWith('.json') ? [path.parse(name).name] : []
          )
      : [],
  reset: () => fs.rmSync(dir, { force: true, recursive: true }),
  set: (connectionId: string, shared: boolean) => {
    const file = path.join(dir, `${connectionId}.json`)
    if (!shared) {
      fs.rmSync(file, { force: true })
      return
    }
    fs.mkdirSync(dir, { mode: 0o700, recursive: true })
    fs.writeFileSync(file, '{}', { mode: 0o600 })
  },
})

export const sharedConnections = sharedConnectionsIn(configFiles.shared)
