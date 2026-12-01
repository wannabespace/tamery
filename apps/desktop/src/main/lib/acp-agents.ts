import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { execFile } from 'node:child_process'
import { homedir } from 'node:os'
import process from 'node:process'
import { promisify } from 'node:util'

import spawn from 'cross-spawn'
import { Effect, Schema } from 'effect'
import type { IpcMainInvokeEvent } from 'electron'
import { BrowserWindow, dialog } from 'electron'
import { v7 } from 'uuid'

import { AcpFailed } from '../errors'
import { createPrivateStore } from './private-store'

export interface AcpAgent {
  args: string[]
  command: string
  id: string
  name: string
}

/** WARN: Code execution on this computer: commands never leave this device (the app sends only an agent's id and name to Settings → Providers), and the list changes only through `addAgent`'s native confirmation. */
const store = createPrivateStore<{ agents: AcpAgent[] }>({
  defaults: { agents: [] },
  name: 'acp-agents',
})

export const listAgents = () => store.get('agents')

const NO_CONTROL_CHARACTERS = /^\P{C}*$/u
const Text = Schema.String.check(
  Schema.isMaxLength(1000),
  Schema.isPattern(NO_CONTROL_CHARACTERS)
)

// WARN: The renderer is not trusted with code execution: a line break or a bidirectional override in a name or an argument could hide or reorder the real command in the confirmation.
const decodeAgent = Schema.decodeUnknownEffect(
  Schema.Struct({
    args: Schema.mutable(Schema.Array(Text)).check(Schema.isMaxLength(100)),
    command: Text.check(Schema.isNonEmpty()),
    name: Text.check(Schema.isNonEmpty(), Schema.isMaxLength(100)),
  })
)

const confirmAgent = (
  agent: Omit<AcpAgent, 'id'>,
  event?: IpcMainInvokeEvent
) =>
  Effect.promise(() => {
    const parent =
      (event && BrowserWindow.fromWebContents(event.sender)) ??
      BrowserWindow.getAllWindows()[0]
    const options = {
      buttons: ['Cancel', 'Add Agent'],
      cancelId: 0,
      defaultId: 0,
      detail: `Tamery runs this command on this computer, with access to your files and credentials, whenever you chat with ${agent.name}:\n\n${[agent.command, ...agent.args].map((part) => JSON.stringify(part)).join(' ')}`,
      message: `Add ${agent.name}?`,
      type: 'question' as const,
    }
    return parent
      ? dialog.showMessageBox(parent, options)
      : dialog.showMessageBox(options)
  }).pipe(Effect.map(({ response }) => response === 1))

export const addAgent = Effect.fn(function* addAgent(
  input: Omit<AcpAgent, 'id'>,
  event?: IpcMainInvokeEvent
) {
  const agent = yield* decodeAgent(input).pipe(
    Effect.mapError(
      () =>
        new AcpFailed({
          message: 'Name the agent and its command on one line each.',
        })
    )
  )
  if (!(yield* confirmAgent(agent, event))) {
    return null
  }
  store.set('agents', [...listAgents(), { ...agent, id: v7() }])
  return listAgents()
})

export const removeAgent = (agentId: string) =>
  store.set(
    'agents',
    listAgents().filter(({ id }) => id !== agentId)
  )

const SHELL_ENV_MS = 10_000
const ENV_MARK = '_TAMERY_SHELL_ENV_'

// WARN: An app opened from the Dock inherits no shell PATH, and version managers (nvm, fnm, mise) set theirs in `.zshrc`, which only an interactive shell reads; rc files may print anything, so only the text between the marks counts. `env` prints one variable per line: a value holding a line break is cut there.
export const readShellEnv = Effect.fn(function* readShellEnv() {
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

// WARN: cross-spawn finds the program on the PATH of `env` and, on Windows, runs a `.cmd` shim such as `npx`, which plain spawn refuses.
export const spawnAgent = (agent: AcpAgent, env: NodeJS.ProcessEnv) =>
  // WARN: cross-spawn types every child as `ChildProcess`, though `stdio: 'pipe'` always opens all three streams.
  spawn(agent.command, agent.args, {
    cwd: homedir(),
    env: Object.fromEntries(
      Object.entries(env).filter(([key]) => !key.startsWith('ELECTRON_'))
    ),
    stdio: 'pipe',
  }) as ChildProcessWithoutNullStreams
