import { spawn } from 'node:child_process'
import { once } from 'node:events'
import process from 'node:process'
import { stripVTControlCharacters } from 'node:util'

import { Effect } from 'effect'

import { FolderFailed } from '../errors'

const OUTPUT_CHARS = 30_000
const RUN_TIME = '5 minutes'

// WARN(engine): `detached` made the shell lead a process group, so a negative pid ends all the command started; Windows has no groups.
const endAll = (pid: number) =>
  process.platform === 'win32'
    ? Effect.tryPromise(() =>
        once(spawn('taskkill', ['/pid', String(pid), '/t', '/f']), 'close')
      ).pipe(Effect.ignore)
    : Effect.try(() => process.kill(-pid, 'SIGKILL')).pipe(Effect.ignore)

export const runShell = Effect.fn(function* runShell({
  command,
  env,
  root,
}: {
  command: string
  env: NodeJS.ProcessEnv
  root: string
}) {
  let printed = ''
  let truncated = false
  const print = (chunk: string) => {
    const all = printed + chunk
    truncated ||= all.length > OUTPUT_CHARS
    printed = all.slice(-OUTPUT_CHARS)
  }
  // WARN(engine): A folder that is gone emits 'error' on the next tick; listening in the same tick keeps it from crashing the main process.
  const { closed } = yield* Effect.acquireRelease(
    Effect.sync(() => {
      const child = spawn(command, {
        cwd: root,
        detached: process.platform !== 'win32',
        env,
        shell: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      })
      child.stdout.setEncoding('utf-8').on('data', print)
      child.stderr.setEncoding('utf-8').on('data', print)
      return { child, closed: once(child, 'close') }
    }),
    ({ child }) => (child.pid ? endAll(child.pid) : Effect.void)
  )
  const exitCode = yield* Effect.tryPromise({
    catch: () =>
      new FolderFailed({
        message: 'The command did not start. Check that the folder is there.',
      }),
    try: () => closed,
  }).pipe(
    Effect.map(([code]: (number | null)[]) => code ?? null),
    Effect.timeoutOrElse({
      duration: RUN_TIME,
      orElse: () => Effect.succeed(null),
    })
  )
  return { exitCode, output: stripVTControlCharacters(printed), truncated }
}, Effect.scoped)
