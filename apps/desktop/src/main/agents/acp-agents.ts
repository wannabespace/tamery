import { execFile } from 'node:child_process'
import { homedir } from 'node:os'
import process from 'node:process'
import { promisify } from 'node:util'

import { AGENT_PRESETS } from '@tamery/shared/ai/provider'
import { spawn } from 'cross-spawn'
import { Effect, Schema } from 'effect'
import { SecureRandom } from 'effect/crypto'
import type { IpcMainInvokeEvent } from 'electron'
import { BrowserWindow, dialog } from 'electron'

import { AcpFailed } from '../errors'
import { createPrivateStore } from '../keys/private-store'
import { getPresetCommand, toCurrentPreset } from './acp-presets'

export interface AcpAgent {
  args: string[]
  command: string
  id: string
  name: string
  preset?: string
}

/** WARN(security): Code execution here: commands stay on this device (Settings → AI gets only id, name and family), added via `confirmNewAgent`'s confirmation or `presetAgent`. */
const store = createPrivateStore<{ agents: AcpAgent[] }>({
  defaults: { agents: [] },
  name: 'acp-agents',
})

export const listAgents = () => store.get('agents').map(toCurrentPreset)

// WARN(contract): Run at start, so an agent saved before `preset` learns it while its command is still the current one.
export const rememberPresets = () => {
  if (store.get('agents').some((agent) => !agent.preset)) {
    store.set('agents', listAgents())
  }
}

export const findAgent = (agentId: string) =>
  Effect.fromNullishOr(listAgents().find(({ id }) => id === agentId)).pipe(
    Effect.mapError(
      () =>
        new AcpFailed({ message: 'This agent is no longer in Settings → AI.' })
    )
  )

const NO_CONTROL_CHARACTERS = /^\P{C}*$/u
const Text = Schema.String.check(
  Schema.isMaxLength(1000),
  Schema.isPattern(NO_CONTROL_CHARACTERS)
)

// WARN(security): The renderer is not trusted with code execution: a line break or bidi override in a name or argument could hide or reorder the real command shown.
const decodeAgent = Schema.decodeUnknownEffect(
  Schema.Struct({
    args: Schema.mutable(Schema.Array(Text)).check(Schema.isMaxLength(100)),
    command: Text.check(Schema.isNonEmpty()),
    name: Text.check(Schema.isNonEmpty(), Schema.isMaxLength(100)),
  })
)

export const saveAgent = (agent: AcpAgent) => {
  store.set('agents', [...listAgents(), agent])
  return listAgents()
}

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

export const confirmNewAgent = Effect.fn(function* confirmNewAgent(
  input: Omit<AcpAgent, 'id' | 'preset'>,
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
  return { ...agent, id: SecureRandom.uuidV7Unsafe() }
})

// WARN(security): A preset's command is looked up here by id, never taken from the renderer, which is why it needs no confirmation.
export const presetAgent = Effect.fn(function* presetAgent(id: string) {
  const preset = AGENT_PRESETS.find((item) => item.id === id)
  if (!preset) {
    return yield* new AcpFailed({ message: 'Unknown agent.' })
  }
  return {
    ...getPresetCommand(preset),
    id: SecureRandom.uuidV7Unsafe(),
    name: preset.name,
    preset: preset.id,
  } satisfies AcpAgent
})

export const removeAgent = (agentId: string) =>
  store.set(
    'agents',
    listAgents().filter(({ id }) => id !== agentId)
  )

const SHELL_ENV_MS = 10_000
const ENV_MARK = '_TAMERY_SHELL_ENV_'

// WARN(engine): A Dock-opened app has no shell PATH and version managers set it in `.zshrc`; rc files print anything, so only text between the marks counts, one line per value.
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

// WARN(engine): cross-spawn finds the program on the PATH of `env` and, on Windows, runs a `.cmd` shim such as `npx`, which plain spawn refuses.
export const spawnAgent = (agent: AcpAgent, env: NodeJS.ProcessEnv) =>
  spawn(agent.command, agent.args, {
    cwd: homedir(),
    // WARN(security): The agent gets the login shell's env minus `ELECTRON_*`: never add a Tamery secret to it.
    env: Object.fromEntries(
      Object.entries(env).filter(([key]) => !key.startsWith('ELECTRON_'))
    ),
    stdio: 'pipe',
  })
