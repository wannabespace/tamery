import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'

import { log } from '@clack/prompts'
import { MACHINE_INSTALL_COMMANDS } from '@tamery/shared/machine'
import { toError } from '@tamery/shared/utils'
import { Result } from 'better-result'

import { analytics } from '../analytics'
import { env } from '../env'
import { installer } from '../installer'
import { paint } from '../paint'
import { updates } from '../update-check'

const UPDATE_TIMEOUT_MS = 30_000
const isWindows = process.platform === 'win32'
const fromScript = installer === 'shell' || installer === 'powershell'
// oxlint-disable-next-line tamery/no-comments
/** Sync with `INSTALL_DIR` in `apps/main/public/cli/install.sh` and `$dir` in `install.ps1`. */
const SCRIPT_BINARY = path.join(
  os.homedir(),
  '.tamery',
  'bin',
  isWindows ? 'tamery.exe' : 'tamery'
)

// oxlint-disable-next-line tamery/no-comments
/**
 * `curl … | sh` exits 0 when curl fails, so the script is downloaded and checked here. npm's `.ps1` shims fail under
 * PowerShell's default execution policy, so Windows package managers go through cmd.
 */
const run = async (command: string, version: string) => {
  const spawn = (args: string[], stdin: Response | 'inherit' = 'inherit') =>
    Bun.spawn(args, {
      env: { ...process.env, TAMERY_VERSION: version },
      stderr: 'inherit',
      stdin,
      stdout: 'inherit',
    }).exited
  if (installer === 'shell') {
    const script = await fetch(`${env.MAIN_URL}/cli/install.sh`, {
      signal: AbortSignal.timeout(UPDATE_TIMEOUT_MS),
    })
    if (!script.ok) {
      throw new Error(
        `Could not download the install script: ${env.MAIN_URL} answered ${script.status}.`
      )
    }
    return spawn(['sh', '-s'], script)
  }
  if (!isWindows) {
    return spawn(['sh', '-c', command])
  }
  return spawn(
    fromScript
      ? ['powershell.exe', '-NoProfile', '-Command', command]
      : ['cmd.exe', '/d', '/s', '/c', command]
  )
}

// oxlint-disable-next-line tamery/no-comments
/**
 * Windows can't delete a running .exe, and the package manager replaces its folder, so it is renamed beside the global
 * `node_modules` on the same drive. One name: the next update deletes it, unless a machine still runs it.
 */
const moveRunningBinaryAside = () => {
  if (!isWindows || fromScript) {
    return null
  }
  const prefix = process.execPath.slice(
    0,
    process.execPath.toLowerCase().indexOf('\\node_modules\\')
  )
  const aside = path.join(prefix, 'tamery.exe.old')
  const moved = Result.try(() => {
    fs.rmSync(aside, { force: true })
    fs.renameSync(process.execPath, aside)
  })
  if (moved.isErr()) {
    throw new Error(
      `Could not move ${process.execPath} aside to replace it: ${toError(moved.error.cause).message} Stop any running tamery machine and try again.`
    )
  }
  return aside
}

const putBack = (aside: string) =>
  Result.try(() => {
    if (!fs.existsSync(process.execPath)) {
      fs.mkdirSync(path.dirname(process.execPath), { recursive: true })
      fs.renameSync(aside, process.execPath)
    }
  }).isOk()

const report = (result: 'failed' | 'up_to_date' | 'updated') =>
  analytics.capture('cli_update_run', { installer, result })

export const update = async () => {
  const fetched = await updates.fetchLatest(UPDATE_TIMEOUT_MS)
  if (fetched.isErr()) {
    await report('failed')
    throw new Error(
      `Could not look up the latest version: ${toError(fetched.error.cause).message}`
    )
  }
  const latest = fetched.value
  if (!updates.isNewer(latest)) {
    await report('up_to_date')
    log.success(
      `Tamery CLI ${env.VERSION} is up to date. The latest release is ${latest}.`
    )
    return
  }

  const install = MACHINE_INSTALL_COMMANDS[installer]
  // oxlint-disable-next-line tamery/no-comments
  // Pinned, here and through TAMERY_VERSION, so neither the package manager's idea of latest nor the user's TAMERY_VERSION picks another.
  const command = fromScript ? install : `${install}@${latest}`
  log.step(`Updating ${env.VERSION} to ${latest}: ${paint.dim(command)}`)

  const aside = moveRunningBinaryAside()
  const ran = await Result.tryPromise(() => run(command, latest))
  if (ran.isErr() || ran.value !== 0 || !fs.existsSync(process.execPath)) {
    const reason = ran.isErr()
      ? toError(ran.error.cause).message
      : `${command} ${ran.value === 0 ? `left no tamery at ${process.execPath}` : `exited with code ${ran.value}`}.`
    const lost =
      aside && !putBack(aside) ? ` The previous tamery is at ${aside}.` : ''
    await report('failed')
    throw new Error(
      `Update failed: ${reason}${lost} Fix that and run ${paint.accent('tamery update')} again${isWindows ? ', after stopping any running tamery machine' : ''}.`
    )
  }

  await report('updated')
  log.success(
    `Updated to ${latest}. Restart ${paint.accent('tamery machine')} if it is running.`
  )
  const runsElsewhere =
    fromScript &&
    !Result.try(
      () =>
        fs.realpathSync.native(SCRIPT_BINARY) ===
        fs.realpathSync.native(process.execPath)
    ).unwrapOr(true)
  if (runsElsewhere) {
    log.warn(
      `The update went to ${SCRIPT_BINARY}, but this tamery is ${process.execPath}. Delete it, or replace it with the new one.`
    )
  }
}
