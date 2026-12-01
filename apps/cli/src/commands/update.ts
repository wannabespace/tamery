import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'

import { log } from '@clack/prompts'
import { MACHINE_INSTALL_COMMANDS } from '@tamery/shared/machine'
import { toError } from '@tamery/shared/utils'
import { Effect, Result } from 'effect'

import { Analytics } from '../analytics'
import { env } from '../env'
import { causedBy, InstallFailed, UpdateFailed } from '../errors'
import { installer } from '../installer'
import { paint } from '../paint'
import { Updates } from '../update-check'

const UPDATE_TIMEOUT_MS = 30_000
const isWindows = process.platform === 'win32'
const fromScript = installer === 'shell' || installer === 'powershell'
/** WARN(sync): Sync with `INSTALL_DIR` in `apps/main/public/cli/install.sh` and `$dir` in `install.ps1`. */
const SCRIPT_BINARY = path.join(
  os.homedir(),
  '.tamery',
  'bin',
  isWindows ? 'tamery.exe' : 'tamery'
)

/** WARN(engine): `curl … | sh` exits 0 when curl fails, and npm's `.ps1` shims fail under PowerShell's default execution policy. */
const install = Effect.fn(function* install(command: string, version: string) {
  const spawn = (args: string[], stdin: Response | 'inherit' = 'inherit') =>
    Effect.tryPromise({
      catch: causedBy(InstallFailed),
      try: () =>
        Bun.spawn(args, {
          env: { ...process.env, TAMERY_VERSION: version },
          stderr: 'inherit',
          stdin,
          stdout: 'inherit',
        }).exited,
    })
  if (installer === 'shell') {
    const script = yield* Effect.tryPromise({
      catch: causedBy(InstallFailed),
      try: () =>
        fetch(`${env.MAIN_URL}/cli/install.sh`, {
          signal: AbortSignal.timeout(UPDATE_TIMEOUT_MS),
        }),
    })
    if (!script.ok) {
      return yield* new InstallFailed({
        message: `Could not download the install script: ${env.MAIN_URL} answered ${script.status}.`,
      })
    }
    return yield* spawn(['sh', '-s'], script)
  }
  if (!isWindows) {
    return yield* spawn(['sh', '-c', command])
  }
  return yield* spawn(
    fromScript
      ? ['powershell.exe', '-NoProfile', '-Command', command]
      : ['cmd.exe', '/d', '/s', '/c', command]
  )
})

/** WARN(engine): Windows can't delete a running .exe, and renaming it beside the global `node_modules` keeps it on the same drive. */
const moveRunningBinaryAside = () => {
  if (!isWindows || fromScript) {
    return Effect.succeed(null)
  }
  const prefix = process.execPath.slice(
    0,
    process.execPath.toLowerCase().indexOf('\\node_modules\\')
  )
  const aside = path.join(prefix, 'tamery.exe.old')
  return Effect.try({
    catch: (cause) =>
      new UpdateFailed({
        message: `Could not move ${process.execPath} aside to replace it: ${toError(cause).message} Stop any running tamery machine and try again.`,
      }),
    try: () => {
      fs.rmSync(aside, { force: true })
      fs.renameSync(process.execPath, aside)
      return aside
    },
  })
}

const putBack = (aside: string) =>
  Result.isSuccess(
    Result.try(() => {
      if (!fs.existsSync(process.execPath)) {
        fs.mkdirSync(path.dirname(process.execPath), { recursive: true })
        fs.renameSync(aside, process.execPath)
      }
    })
  )

export const update = Effect.gen(function* update() {
  const analytics = yield* Analytics
  const updates = yield* Updates
  const report = (result: 'failed' | 'up_to_date' | 'updated') =>
    analytics.capture('cli_update_run', { installer, result })
  const fetched = yield* Effect.result(updates.fetchLatest(UPDATE_TIMEOUT_MS))
  if (Result.isFailure(fetched)) {
    yield* report('failed')
    return yield* new UpdateFailed({
      message: `Could not look up the latest version: ${fetched.failure.message}`,
    })
  }
  const latest = fetched.success
  if (!updates.isNewer(latest)) {
    yield* report('up_to_date')
    log.success(
      `Tamery CLI ${env.VERSION} is up to date. The latest release is ${latest}.`
    )
    return
  }

  const command = fromScript
    ? MACHINE_INSTALL_COMMANDS[installer]
    : `${MACHINE_INSTALL_COMMANDS[installer]}@${latest}`
  log.step(`Updating ${env.VERSION} to ${latest}: ${paint.dim(command)}`)

  const aside = yield* moveRunningBinaryAside()
  const ran = yield* Effect.result(install(command, latest))
  if (
    Result.isFailure(ran) ||
    ran.success !== 0 ||
    !fs.existsSync(process.execPath)
  ) {
    const reason = Result.isFailure(ran)
      ? ran.failure.message
      : `${command} ${ran.success === 0 ? `left no tamery at ${process.execPath}` : `exited with code ${ran.success}`}.`
    const lost =
      aside && !putBack(aside) ? ` The previous tamery is at ${aside}.` : ''
    yield* report('failed')
    return yield* new UpdateFailed({
      message: `Update failed: ${reason}${lost} Fix that and run ${paint.accent('tamery update')} again${isWindows ? ', after stopping any running tamery machine' : ''}.`,
    })
  }

  yield* report('updated')
  log.success(
    `Updated to ${latest}. Restart ${paint.accent('tamery machine')} if it is running.`
  )
  const runsElsewhere =
    fromScript &&
    !Result.getOrElse(
      Result.try(
        () =>
          fs.realpathSync.native(SCRIPT_BINARY) ===
          fs.realpathSync.native(process.execPath)
      ),
      () => true
    )
  if (runsElsewhere) {
    log.warn(
      `The update went to ${SCRIPT_BINARY}, but this tamery is ${process.execPath}. Delete it, or replace it with the new one.`
    )
  }
})
