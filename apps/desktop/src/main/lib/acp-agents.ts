import { spawn } from 'node:child_process'
import { homedir } from 'node:os'
import process from 'node:process'

import { Effect } from 'effect'
import type { IpcMainInvokeEvent } from 'electron'
import { BrowserWindow, dialog } from 'electron'
import { v7 } from 'uuid'

import { createPrivateStore } from './private-store'

export interface AcpAgent {
  args: string[]
  command: string
  id: string
  name: string
}

/** WARN: Code execution on this computer: the list never leaves this device and changes only through `addAgent`'s native confirmation. */
const store = createPrivateStore<{ agents: AcpAgent[] }>({
  defaults: { agents: [] },
  name: 'acp-agents',
})

export const listAgents = () => store.get('agents')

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
      detail: `Tamery runs this command on this computer, with access to your files and credentials, whenever you chat with ${agent.name}:\n\n${[agent.command, ...agent.args].join(' ')}`,
      message: `Add ${agent.name}?`,
      type: 'question' as const,
    }
    return parent
      ? dialog.showMessageBox(parent, options)
      : dialog.showMessageBox(options)
  }).pipe(Effect.map(({ response }) => response === 1))

export const addAgent = Effect.fn(function* addAgent(
  agent: Omit<AcpAgent, 'id'>,
  event?: IpcMainInvokeEvent
) {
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

export const spawnAgent = (agent: AcpAgent) => {
  // WARN: An app opened from the Dock inherits no shell PATH, so `npx` and `node` resolve only through the user's login shell.
  const [file, args] =
    process.platform === 'win32'
      ? [agent.command, agent.args]
      : [
          process.env.SHELL || '/bin/sh',
          ['-lc', 'exec "$0" "$@"', agent.command, ...agent.args],
        ]
  return spawn(file, args, {
    cwd: homedir(),
    env: Object.fromEntries(
      Object.entries(process.env).filter(
        ([key]) => !key.startsWith('ELECTRON_')
      )
    ),
    stdio: 'pipe',
  })
}
