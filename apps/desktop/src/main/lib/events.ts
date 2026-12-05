import type { QueryExecutor } from '@tamery/connection/queries/executor'
import { localSkills } from '@tamery/shared/ai/local-skills'
import type {
  MenuPopupRequest,
  MenuPopupResult,
} from '@tamery/shared/desktop/context-menu'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { omit } from '@tamery/shared/utils'
import { Effect } from 'effect'
import type { IpcMainInvokeEvent } from 'electron'
import { app, ipcMain, nativeTheme } from 'electron'

import type { CopyDatabaseRequest } from '../copy-database'
import { Acp } from './acp'
import { AgentActivity } from './agent-activity'
import { appIcon } from './app-icon'
import { popupNativeContextMenu } from './context-menu'
import { pickDatabaseFile } from './database-file'
import { connectionLinks } from './deep-link'
import { DeviceEncryption } from './device-encryption'
import { machineFetch } from './machine-fetch'
import { MachineHost } from './machine-host'
import { Mcp } from './mcp'
import { mcpServers } from './mcp-servers'
import { notifyUnfocused } from './notify'
import { QueryProcess } from './query-process'
import { registerHandlers } from './register-handlers'
import { runtime } from './runtime'
import { pickSshKeyFile } from './ssh-key-file'
import { autoUpdater } from './todesktop'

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
      ...acp,
      add: fromRenderer(acp.add),
      prompt: fromRenderer(acp.prompt),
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
    appIcon,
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
