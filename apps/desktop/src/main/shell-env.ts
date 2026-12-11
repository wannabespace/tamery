import { execFile } from 'node:child_process'
import process from 'node:process'
import { promisify } from 'node:util'

import { Effect } from 'effect'

const SHELL_ENV_MS = 10_000
const ENV_MARK = '_TAMERY_SHELL_ENV_'

// WARN(engine): A Dock-opened app has no shell PATH and version managers set it in `.zshrc`; rc files print anything, so only text between the marks counts, one line per value.
const readLoginEnv = Effect.fn(function* readLoginEnv() {
  if (process.platform === 'win32') {
    return process.env
  }
  const output = yield* Effect.tryPromise(() =>
    promisify(execFile)(
      process.env.SHELL || '/bin/sh',
      [
        '-ilc',
        `command printf %s ${ENV_MARK}; command env; command printf %s ${ENV_MARK}`,
      ],
      {
        env: { ...process.env, DISABLE_AUTO_UPDATE: 'true' },
        timeout: SHELL_ENV_MS,
      }
    )
  ).pipe(
    Effect.map(({ stdout }) => stdout),
    Effect.orElseSucceed(() => '')
  )
  const [, printed] = output.split(ENV_MARK)
  if (!printed) {
    return process.env
  }
  return Object.fromEntries(
    printed.split('\n').flatMap((line) => {
      const at = line.indexOf('=')
      return at > 0 ? [[line.slice(0, at), line.slice(at + 1)]] : []
    })
  )
})

// WARN(security): Agents and commands get the login shell's env minus `ELECTRON_*`: never add a Tamery secret to it.
export const readShellEnv = () =>
  Effect.map(readLoginEnv(), (env): NodeJS.ProcessEnv =>
    Object.fromEntries(
      Object.entries(env).filter(([key]) => !key.startsWith('ELECTRON_'))
    )
  )
