import type { AcpEvent } from '@tamery/ai/agent/acp-chunks'
import { replaceErrorPrefix } from '@tamery/connection/queries'
import type { McpReply, McpRequest, McpSource } from '@tamery/shared/ai/mcp'
import type { UpdatesStatus } from '@tamery/shared/desktop/updates'
import type { AnyFunction } from '@tamery/shared/utils'
import { toError } from '@tamery/shared/utils'
import type { Effect } from 'effect'
import { contextBridge, ipcRenderer, webUtils } from 'electron'

import type {
  AgentAskDecided,
  AgentHostStatus,
} from '../main/agents/agent-host'
import type { ElectronApi } from '../main/ipc/events'
import type { sendToast } from '../main/main'
import type { DesktopCapture } from '../main/windows/capture'

type Promisified<T> = {
  [K in keyof T]: T[K] extends Effect.Effect<infer Success, unknown, unknown>
    ? () => Promise<Success>
    : T[K] extends (...args: infer A) => infer R
      ? (
          ...args: A
        ) => [R] extends [Effect.Effect<infer Success, unknown, unknown>]
          ? Promise<Success>
          : Promise<Awaited<R>>
      : Promisified<T[K]>
}

export type ElectronPreload = Promisified<ElectronApi> & {
  agentActivity: {
    onChanged: (callback: () => void) => () => void
  }
  acp: {
    onEvent: (
      callback: (params: { chatId: string; event: AcpEvent }) => void
    ) => () => void
  }
  agentHost: {
    onDecided: (callback: (decided: AgentAskDecided) => void) => () => void
    onStatus: (callback: (status: AgentHostStatus) => void) => () => void
  }
  app: {
    onCapture: (callback: (payload: DesktopCapture) => void) => () => void
    onUpdatesStatus: (
      callback: (params: { status: UpdatesStatus; message?: string }) => void
    ) => () => void
    onSendToast: (
      callback: (params: Parameters<typeof sendToast>[0]) => void
    ) => () => void
    onFullscreenChange: (
      callback: (isFullscreen: boolean) => void
    ) => () => void
    onFocusChange: (callback: (isFocused: boolean) => void) => () => void
    onUrlOpened: (callback: () => void) => () => void
    openWindow: (route: string) => Promise<void>
  }
  copyDatabase: {
    onLog: (
      callback: (params: { copyId: string; line: string }) => void
    ) => () => void
  }
  machine: {
    onStatus: (
      callback: (status: ReturnType<ElectronApi['machine']['status']>) => void
    ) => () => void
  }
  mcp: {
    serve: (source: McpSource) => () => void
  }
  databaseFile: {
    getPath: (file: File) => string
  }
  versions: {
    node: () => string
    chrome: () => string
    electron: () => string
  }
}

const handleElectronError =
  <T extends AnyFunction>(
    fn: T
  ): ((...args: Parameters<T>) => Promise<Awaited<ReturnType<T>>>) =>
  async (...args: Parameters<T>) => {
    try {
      return await fn(...args)
    } catch (error) {
      if (error instanceof Error) {
        const message = replaceErrorPrefix(
          error.message.replace(/^Error invoking remote method '[^']+': /u, '')
        )

        throw new Error(message, { cause: error })
      }
      throw error
    }
  }

const onEvent = <T>(
  channel: string,
  onMessage: (params: T) => void
): (() => void) => {
  const listener = (_event: Electron.IpcRendererEvent, params: T) => {
    onMessage(params)
  }
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.off(channel, listener)
}

let mcpSource: McpSource | null = null

ipcRenderer.on('mcp.request', async (event, request: McpRequest) => {
  const [port] = event.ports
  if (!port) {
    return
  }
  const reply = (message: McpReply) => port.postMessage(message)
  if (!mcpSource) {
    reply({ idle: true })
    return
  }
  const method = mcpSource[request.method] as (
    args: McpRequest['args'],
    onAbort: (listener: () => void) => void
  ) => unknown
  reply(
    await Promise.resolve()
      .then(async (): Promise<McpReply> => ({
        result: await method(request.args, (listener) => {
          port.addEventListener('message', listener)
          port.start()
        }),
      }))
      .catch((error: unknown) => ({ error: toError(error).message }))
  )
})

const invokeChannel = (channel: string) =>
  handleElectronError((arg?: unknown) => ipcRenderer.invoke(channel, arg))

// WARN(sync): A method's channel is its key path, so sync with `registerHandlers` in main.
const namespaceBridge = <K extends string>(
  prefix: string,
  methods: readonly K[]
) =>
  Object.fromEntries(
    methods.map((method) => [method, invokeChannel(`${prefix}.${method}`)])
  ) as Record<K, ReturnType<typeof invokeChannel>>

const dialectQueryBridge = (dialect: string) =>
  namespaceBridge(`query.${dialect}`, [
    'beginTransaction',
    'cancel',
    'commitTransaction',
    'execute',
    'executeTransaction',
    'openSession',
    'rollbackTransaction',
    'transactionStatus',
  ])

contextBridge.exposeInMainWorld('electron', {
  acp: {
    ...namespaceBridge('acp', [
      'add',
      'addPreset',
      'agents',
      'answer',
      'cancel',
      'close',
      'detect',
      'forgetLimits',
      'limits',
      'prompt',
      'refreshLimits',
      'remove',
    ]),
    onEvent: (onMessage) => onEvent('acp.event', onMessage),
  },
  agentHost: {
    ...namespaceBridge('agentHost', ['pickFolder', 'setHosting', 'status']),
    onDecided: (onMessage) => onEvent('agentHost.decided', onMessage),
    onStatus: (onMessage) => onEvent('agentHost.status', onMessage),
  },
  app: {
    ...namespaceBridge('app', [
      'checkForUpdates',
      'openWindow',
      'quitAndInstall',
      'relaunch',
      'setNativeTheme',
    ]),
    onCapture: (onMessage) => onEvent('capture', onMessage),
    onFocusChange: (onMessage) => onEvent('focus-changed', onMessage),
    onFullscreenChange: (onMessage) => onEvent('fullscreen-changed', onMessage),
    onSendToast: (onMessage) => onEvent('toast', onMessage),
    onUpdatesStatus: (onMessage) => onEvent('updates-status', onMessage),
    onUrlOpened: (onMessage) => onEvent('url-opened', onMessage),
  },
  agentActivity: {
    ...namespaceBridge('agentActivity', ['clear', 'list', 'record']),
    onChanged: (onMessage) => onEvent('agentActivity.changed', onMessage),
  },
  connectionLinks: namespaceBridge('connectionLinks', [
    'isDefault',
    'setDefault',
    'take',
  ]),
  copyDatabase: {
    ...namespaceBridge('copyDatabase', ['cancel', 'start']),
    onLog: (onMessage) => onEvent('copyDatabase.log', onMessage),
  },
  databaseFile: {
    ...namespaceBridge('databaseFile', ['pick']),
    getPath: (file: File) => webUtils.getPathForFile(file),
  },
  deviceEncryption: namespaceBridge('deviceEncryption', [
    'createKey',
    'decrypt',
    'encrypt',
    'reset',
  ]),
  folders: namespaceBridge('folders', [
    'clear',
    'delete',
    'edit',
    'forget',
    'get',
    'isAuto',
    'judge',
    'list',
    'pick',
    'read',
    'runCommand',
    'search',
    'setAuto',
    'stopCommand',
  ]),
  localDatabases: namespaceBridge('localDatabases', ['find', 'unlock']),
  localSkills: namespaceBridge('localSkills', ['list']),
  machine: {
    ...namespaceBridge('machine', [
      'enable',
      'fetch',
      'forget',
      'renew',
      'setPublicUrl',
      'setTeammate',
      'share',
      'status',
      'teammates',
      'turnOff',
      'turnOn',
    ]),
    onStatus: (onMessage) => onEvent('machine.status', onMessage),
  },
  mcp: {
    ...namespaceBridge('mcp', [
      'clients',
      'connectionAccess',
      'forgetClient',
      'regenerateToken',
      'setAccess',
      'setEnabled',
      'status',
    ]),
    serve: (source) => {
      mcpSource = source
      return () => {
        mcpSource = null
      }
    },
  },
  mcpServers: namespaceBridge('mcpServers', [
    'add',
    'call',
    'list',
    'remove',
    'setEnabled',
    'tools',
  ]),
  menu: namespaceBridge('menu', ['popup']),
  notifications: namespaceBridge('notifications', ['notify']),
  openAtLogin: namespaceBridge('openAtLogin', ['get', 'set']),
  query: {
    clickhouse: dialectQueryBridge('clickhouse'),
    duckdb: dialectQueryBridge('duckdb'),
    mongodb: dialectQueryBridge('mongodb'),
    mssql: dialectQueryBridge('mssql'),
    mysql: dialectQueryBridge('mysql'),
    oracle: dialectQueryBridge('oracle'),
    postgres: dialectQueryBridge('postgres'),
    sqlite: dialectQueryBridge('sqlite'),
  },
  ssh: namespaceBridge('ssh', ['pickKeyFile']),
  versions: {
    ...namespaceBridge('versions', ['app']),
    chrome: () => process.versions.chrome,
    electron: () => process.versions.electron,
    node: () => process.versions.node,
  },
} satisfies ElectronPreload)
