import type { QueryExecutor } from '@tamery/connection/queries/executor'
import type {
  MenuPopupRequest,
  MenuPopupResult,
} from '@tamery/shared/context-menu'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { localSkills } from '@tamery/shared/local-skills'
import { omit } from '@tamery/shared/utils'
import { Effect } from 'effect'
import type { IpcMainInvokeEvent } from 'electron'
import { app, ipcMain, nativeTheme } from 'electron'

import type { CopyDatabaseRequest } from '../copy-database'
import { Acp } from './acp'
import { appIcon } from './app-icon'
import { popupNativeContextMenu } from './context-menu'
import { pickDatabaseFile } from './database-file'
import { connectionLinks } from './deep-link'
import { DeviceEncryption } from './device-encryption'
import { machineFetch } from './machine-fetch'
import { MachineHost } from './machine-host'
import { Mcp } from './mcp'
import { notifyUnfocused } from './notify'
import { QueryProcess } from './query-process'
import { runtime } from './runtime'
import { pickSshKeyFile } from './ssh-key-file'
import { autoUpdater } from './todesktop'

const loadLocalDatabases = () =>
  import('@tamery/connection/local-databases/find')

const openAtLogin = {
  get: () => {
    const settings = app.getLoginItemSettings()
    // WARN: On Windows `openAtLogin` stays true after the user disables Tamery in Task Manager.
    return process.platform === 'win32'
      ? settings.executableWillLaunchAtLogin
      : settings.openAtLogin
  },
  set: (enabled: boolean) => {
    app.setLoginItemSettings({ openAtLogin: enabled })
    return openAtLogin.get()
  },
}

// WARN: `registerHandlers` passes the IPC event itself; the renderer's type must not offer to send one.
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
      find: async () => {
        const { localDatabases } = await loadLocalDatabases()

        return Effect.runPromise(localDatabases.find)
      },
      unlock: async (connectionString: string) => {
        const { localDatabases } = await loadLocalDatabases()

        return Effect.runPromise(localDatabases.unlock(connectionString))
      },
    },
    localSkills,
    machine: { ...omit(yield* MachineHost, ['restore']), fetch: machineFetch },
    mcp: omit(yield* Mcp, ['restore']),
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

const isHandlerEffect = (
  value: unknown
): value is Effect.Effect<unknown, { message: string }> =>
  Effect.isEffect(value)

export const registerHandlers = (
  prefix: string,
  value: unknown,
  isAppUrl: (url: string) => boolean
) => {
  if (typeof value === 'function' || Effect.isEffect(value)) {
    ipcMain.handle(prefix, (event, arg) => {
      if (!isAppUrl(event.senderFrame?.url ?? '')) {
        throw new Error(`Refused ${prefix} from outside the app`)
      }
      const result = Effect.isEffect(value) ? value : value(arg, event)
      // WARN: A failure reaches the renderer as `String(error)`, whose prefix the preload strips only when it reads `Error: `.
      return isHandlerEffect(result)
        ? runtime.runPromise(
            result.pipe(
              Effect.mapError((failure) => new Error(failure.message))
            )
          )
        : result
    })
    return
  }
  if (value && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value)) {
      registerHandlers(`${prefix}.${key}`, nested, isAppUrl)
    }
  }
}

export const initElectronEvents = (isAppUrl: (url: string) => boolean) => {
  for (const [key, value] of Object.entries(runtime.runSync(makeElectron))) {
    registerHandlers(key, value, isAppUrl)
  }
}
