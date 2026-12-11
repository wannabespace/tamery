import { execFile, spawn } from 'node:child_process'
import { once } from 'node:events'
import process from 'node:process'
import { promisify, stripVTControlCharacters } from 'node:util'

import type { Duration } from 'effect'
import { Effect } from 'effect'

import { FolderFailed } from '../errors'

const OUTPUT_CHARS = 30_000
const RUN_TIME = '5 minutes'
const STOP_CHECKS = 20
const SECRET_NAME = /token|key|secret|password|passwd|credential|auth/iu
const SECRET_CHARS = 8

const isAlive = (pid: number) =>
  Effect.try(() => process.kill(pid, 0)).pipe(Effect.orElseSucceed(() => false))

const signal = (pids: number[], kind: NodeJS.Signals) =>
  Effect.forEach(
    pids,
    (pid) => Effect.try(() => process.kill(pid, kind)).pipe(Effect.ignore),
    { discard: true }
  )

const listChildren = Effect.tryPromise(() =>
  promisify(execFile)('ps', ['-A', '-o', 'pid=,ppid='])
).pipe(
  Effect.map(({ stdout }) =>
    stdout.split('\n').flatMap((line) => {
      const [pid, parent] = line.trim().split(/\s+/u).map(Number)
      return pid && parent ? [{ parent, pid }] : []
    })
  ),
  Effect.orElseSucceed(() => [])
)

// WARN(engine): A `setsid` child leaves the group but keeps its parent, so the tree is walked too; one whose parent exited first is out of reach.
const findTree = Effect.fn(function* findTree(pid: number) {
  const pairs = yield* listChildren
  const tree = [pid]
  for (const each of tree) {
    tree.push(
      ...pairs.flatMap(({ parent, pid: child }) =>
        parent === each ? [child] : []
      )
    )
  }
  return [-pid, ...tree]
})

// WARN(engine): `detached` made the shell lead a process group, so a negative pid reaches all it started; Windows has no groups and may reuse an ended pid.
const endAll = Effect.fn(function* endAll(child: {
  exitCode: number | null
  pid?: number
  signalCode: NodeJS.Signals | null
}) {
  const { pid } = child
  if (!pid) {
    return
  }
  const isRunning = child.exitCode === null && child.signalCode === null
  if (process.platform === 'win32') {
    if (isRunning) {
      yield* Effect.tryPromise(() =>
        once(spawn('taskkill', ['/pid', String(pid), '/t', '/f']), 'close')
      ).pipe(Effect.ignore)
    }
    return
  }
  // WARN(race): Once the shell has exited its pid may be another process's, so only its group, which outlives it, is signalled.
  const tree = isRunning ? yield* findTree(pid) : [-pid]
  yield* signal(tree, 'SIGTERM')
  yield* Effect.sleep('100 millis').pipe(
    Effect.repeat({
      times: STOP_CHECKS,
      until: () =>
        Effect.map(
          Effect.forEach(tree, isAlive, { concurrency: 'unbounded' }),
          (alive) => !alive.includes(true)
        ),
    })
  )
  yield* signal(tree, 'SIGKILL')
})

const getSecrets = (env: NodeJS.ProcessEnv) =>
  Object.entries(env)
    .flatMap(([name, value]) =>
      value && value.length >= SECRET_CHARS && SECRET_NAME.test(name)
        ? [value]
        : []
    )
    .toSorted((a, b) => b.length - a.length)

export const makeOutput = (env: NodeJS.ProcessEnv) => {
  let printed = ''
  let truncated = false
  let started = false
  return {
    begin: () => {
      started = true
    },
    hasStarted: () => started,
    print: (chunk: string) => {
      const all = printed + chunk
      truncated ||= all.length > OUTPUT_CHARS
      printed = all.slice(-OUTPUT_CHARS)
    },
    read: () => {
      let output = stripVTControlCharacters(printed)
      for (const secret of getSecrets(env)) {
        output = output.replaceAll(secret, '<redacted>')
      }
      return { output, truncated }
    },
  }
}

export type Output = ReturnType<typeof makeOutput>

export const runShell = Effect.fn(function* runShell({
  command,
  env,
  output,
  root,
  runTime = RUN_TIME,
}: {
  command: string
  env: NodeJS.ProcessEnv
  output: Output
  root: string
  runTime?: Duration.Input
}) {
  // WARN(engine): A folder that is gone emits 'error' on the next tick; listening in the same tick keeps it from crashing the main process.
  const { closed } = yield* Effect.acquireRelease(
    Effect.sync(() => {
      const child = spawn(
        process.platform === 'win32' ? `chcp 65001 >nul & ${command}` : command,
        {
          cwd: root,
          detached: process.platform !== 'win32',
          env,
          shell: true,
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
        }
      )
      output.begin()
      child.stdout.setEncoding('utf-8').on('data', output.print)
      child.stderr.setEncoding('utf-8').on('data', output.print)
      return { child, closed: once(child, 'close') }
    }),
    ({ child }) => endAll(child)
  )
  const ended = yield* Effect.tryPromise({
    catch: () =>
      new FolderFailed({
        message: 'The command did not start. Check that the folder is there.',
      }),
    try: () => closed,
  }).pipe(
    Effect.map(([code]: (number | null)[]) => ({
      exitCode: code ?? null,
      stoppedBy: null,
    })),
    Effect.timeoutOrElse({
      duration: runTime,
      orElse: () =>
        Effect.succeed({ exitCode: null, stoppedBy: 'timeout' as const }),
    })
  )
  return ended
}, Effect.scoped)
