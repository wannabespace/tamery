import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'

import { Result } from 'effect'

const CONFIG_DIR =
  process.env.TAMERY_CONFIG_DIR ?? path.join(os.homedir(), '.config', 'tamery')

const writeTemporary = (file: string, data: string) => {
  fs.mkdirSync(path.dirname(file), { mode: 0o700, recursive: true })
  fs.chmodSync(CONFIG_DIR, 0o700)
  const temporary = `${file}.${randomUUID()}.tmp`
  fs.writeFileSync(temporary, data, { flag: 'wx', mode: 0o600 })
  return temporary
}

/** WARN(race): One file per entry, written once: the machine and the commands are separate processes, so a whole-file rewrite drops the other's writes. */
export const configFiles = {
  browsers: path.join(CONFIG_DIR, 'machine-browsers'),
  dir: CONFIG_DIR,
  /** WARN(race): `linkSync` fails on an existing file, so the first writer wins across processes where a rename would overwrite. */
  create: (file: string, data: string) => {
    const temporary = writeTemporary(file, data)
    const linked = Result.try(() => fs.linkSync(temporary, file))
    fs.rmSync(temporary, { force: true })
    if (Result.isSuccess(linked)) {
      return true
    }
    if (fs.existsSync(file)) {
      return false
    }
    throw linked.failure
  },
  duckdb: path.join(CONFIG_DIR, 'duckdb'),
  key: path.join(CONFIG_DIR, 'machine.key'),
  linkKey: path.join(CONFIG_DIR, 'machine-link-key'),
  machineId: path.join(CONFIG_DIR, 'machine-id'),
  readAll: <T extends object>(dir: string, decode: (text: string) => T) =>
    fs.existsSync(dir)
      ? fs
          .readdirSync(dir)
          .filter((name) => name.endsWith('.json'))
          .flatMap((name) => {
            const read = Result.try(() =>
              fs.readFileSync(path.join(dir, name), 'utf-8')
            )
            return Result.isSuccess(read)
              ? [{ ...decode(read.success), id: path.parse(name).name }]
              : []
          })
      : [],
  remove: (file: string) => fs.rmSync(file, { force: true, recursive: true }),
  removedTeammates: path.join(CONFIG_DIR, 'machine-removed-teammates'),
  requests: path.join(CONFIG_DIR, 'machine-requests'),
  shared: path.join(CONFIG_DIR, 'machine-shared'),
  vault: path.join(CONFIG_DIR, 'machine-secrets.json'),
  write: (file: string, data: string) => {
    fs.renameSync(writeTemporary(file, data), file)
  },
}
