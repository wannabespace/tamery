import type { QueryExecutor } from '@tamery/connection/queries/executor'
import { localSkills } from '@tamery/shared/ai/local-skills-node'
import type {
  MenuPopupRequest,
  MenuPopupResult,
} from '@tamery/shared/desktop/context-menu'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { omit } from '@tamery/shared/utils'
import { Effect } from 'effect'
import type { IpcMainInvokeEvent } from 'electron'
import { app, ipcMain, nativeTheme } from 'electron'

import { Acp } from '../agents/acp'
import { AgentActivity } from '../agents/agent-activity'
import { AgentHost } from '../agents/agent-host'
import type { CopyDatabaseRequest } from '../copy-database'
import { pickDatabaseFile } from '../dialogs/database-file'
import { pickSshKeyFile } from '../dialogs/ssh-key-file'
import { Commands } from '../folders/commands'
import { folders } from '../folders/folders'
import { DeviceEncryption } from '../keys/device-encryption'
import { Mcp } from '../mcp/mcp'
import { mcpServers } from '../mcp/mcp-servers'
import { machineFetch } from '../processes/machine-fetch'
import { MachineHost } from '../processes/machine-host'
import { QueryProcess } from '../processes/query-process'
import { runtime } from '../runtime'
import { popupNativeContextMenu } from '../windows/context-menu'
import { connectionLinks } from '../windows/deep-link'
import { notifyUnfocused } from '../windows/notify'
import { autoUpdater } from '../windows/todesktop'
import { registerHandlers } from './register-handlers'

const loadLocalDatabases = Effect.promise(
  () => import('@tamery/connection/local-databases/find')
)

const openAtLogin = {
  get: () => {
    const settings = app.getLoginItemSettings()
    // WARN(engine): On Windows `openAtLogin` stays true after the user disables Tamery in Task Manager.
    return process.platform === 'win32'
      ? settings.executableWillLaunchAtLogin
      : settings.openAtLogin
  },
  set: (enabled: boolean) => {
    app.setLoginItemSettings({ openAtLogin: enabled })
    return openAtLogin.get()
  },
}

// WARN(contract): `registerHandlers` passes the IPC event itself; the renderer's type must not offer to send one.
const fromRenderer = <A, R>(
  handler: (arg: A, event?: IpcMainInvokeEvent) => R
): ((arg: A) => R) => handler

const makeElectron = Effect.gen(function* makeElectron() {
  const queryProcess = yield* QueryProcess
  const acp = yield* Acp
  const agentHost = yield* AgentHost
  const { runCommand, stopCommand } = yield* Commands

  const queryExecutor = (dialect: Dialect) => {
    const call =
      <Method extends keyof QueryExecutor>(method: Method) =>
      (args: Parameters<QueryExecutor[Method]>[0]) =>
        queryProcess.call(dialect, method, args)
    return {
      beginTransaction: call('beginTransaction'),
      cancel: call('cancel'),
      commitTransaction: call('commitTransaction'),
      execute: call('execute'),
      executeTransaction: call('executeTransaction'),
      openSession: call('openSession'),
      rollbackTransaction: call('rollbackTransaction'),
      transactionStatus: call('transactionStatus'),
    }
  }

  const startCopy = (
    request: CopyDatabaseRequest,
    event?: IpcMainInvokeEvent
  ) =>
    queryProcess.copyDatabase(request, (line) =>
      event?.sender.send('copyDatabase.log', { copyId: request.id, line })
    )

  return {
    acp: {
      ...omit(acp, ['relay']),
      add: fromRenderer(
        (input: Parameters<typeof acp.add>[0], event?: IpcMainInvokeEvent) =>
          Effect.tap(acp.add(input, event), () => agentHost.refresh)
      ),
      addPreset: (id: string) =>
        Effect.tap(acp.addPreset(id), () => agentHost.refresh),
      host: agentHost.connect,
      prompt: fromRenderer(acp.prompt),
      remove: (agentId: string) =>
        Effect.tap(acp.remove(agentId), () => agentHost.refresh),
    },
    app: {
      checkForUpdates: () => autoUpdater?.checkForUpdates(),
      quitAndInstall: () => {
        autoUpdater?.restartAndInstall()
      },
      relaunch: () => {
        app.relaunch()
        app.exit(0)
      },
      setNativeTheme: (theme: 'light' | 'dark' | 'system') => {
        nativeTheme.themeSource = theme
      },
    },
    agentActivity: omit(yield* AgentActivity, ['recordMcp']),
    connectionLinks,
    copyDatabase: {
      cancel: queryProcess.cancelCopy,
      start: startCopy as (
        request: CopyDatabaseRequest
      ) => ReturnType<typeof startCopy>,
    },
    databaseFile: {
      pick: pickDatabaseFile,
    },
    deviceEncryption: yield* DeviceEncryption,
    folders: {
      ...folders,
      runCommand: fromRenderer(runCommand),
      setAuto: fromRenderer(folders.setAuto),
      stopCommand,
    },
    localDatabases: {
      find: Effect.andThen(
        loadLocalDatabases,
        ({ localDatabases }) => localDatabases.find
      ),
      unlock: (connectionString: string) =>
        Effect.andThen(loadLocalDatabases, ({ localDatabases }) =>
          localDatabases.unlock(connectionString)
        ),
    },
    localSkills,
    machine: { ...omit(yield* MachineHost, ['restore']), fetch: machineFetch },
    mcp: omit(yield* Mcp, ['restore']),
    mcpServers,
    menu: {
      popup: ((arg: MenuPopupRequest, event?: IpcMainInvokeEvent) =>
        popupNativeContextMenu(arg, event)) as (
        arg: MenuPopupRequest
      ) => Promise<MenuPopupResult>,
    },
    notifications: {
      notify: notifyUnfocused,
    },
    openAtLogin,
    query: {
      clickhouse: queryExecutor(Dialect.ClickHouse),
      duckdb: queryExecutor(Dialect.DuckDB),
      mongodb: queryExecutor(Dialect.MongoDB),
      mssql: queryExecutor(Dialect.MSSQL),
      mysql: queryExecutor(Dialect.MySQL),
      oracle: queryExecutor(Dialect.Oracle),
      postgres: queryExecutor(Dialect.Postgres),
      sqlite: queryExecutor(Dialect.SQLite),
    } satisfies Record<Dialect, ReturnType<typeof queryExecutor>>,
    ssh: {
      pickKeyFile: pickSshKeyFile,
    },
    versions: {
      app: () => app.getVersion(),
    },
  }
})

export type ElectronApi = Effect.Success<typeof makeElectron>

export const initElectronEvents = (isAppUrl: (url: string) => boolean) => {
  for (const [key, value] of Object.entries(runtime.runSync(makeElectron))) {
    registerHandlers({ ipcMain, isAppUrl, runtime }, key, value)
  }
}
