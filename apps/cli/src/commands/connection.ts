import process from 'node:process'

import { isCancel, log, password, spinner } from '@clack/prompts'
import { connectionParts } from '@tamery/connection/connection-parts'
import { Executors } from '@tamery/connection/dialects'
import { Executor } from '@tamery/connection/queries/executor'
import { connectionSecrets } from '@tamery/connection/secrets'
import { describeConnectionString } from '@tamery/connection/utils'
import type { Dialect } from '@tamery/shared/enums/connection-type'
import {
  ConnectionType,
  getDialect,
} from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'
import { Effect, Result } from 'effect'

import { Analytics } from '../analytics'
import { Api } from '../api'
import {
  ConnectionNotFound,
  NeedsTerminal,
  NotAllowed,
  queryFailed,
  UsageError,
} from '../errors'
import { getLocalAccess } from '../machine/connections'
import { Duckdb } from '../machine/duckdb'
import { printable } from '../machine/printable'
import { enableSshTunnels } from '../machine/ssh'
import { askInTerminal } from '../machine/terminal-question'
import { paint } from '../paint'
import { getAccount } from '../sign-in'
import { Vault } from '../vault'

export const SYNC_OPTIONS = {
  full: SyncType.Cloud,
  metadata: SyncType.CloudWithoutConnectionString,
  'no-password': SyncType.CloudWithoutSecrets,
} satisfies Record<string, SyncType>

const PING: Record<Dialect, string> = {
  clickhouse: 'SELECT 1',
  duckdb: 'SELECT 1',
  mongodb: 'db.runCommand({ ping: 1 })',
  mssql: 'SELECT 1',
  mysql: 'SELECT 1',
  oracle: 'SELECT 1 FROM DUAL',
  postgres: 'SELECT 1',
  sqlite: 'SELECT 1',
}

const signInFromTerminal = Effect.suspend(() =>
  getAccount(!!process.stdin.isTTY)
)

/** WARN(security): Never from a flag, which would put the password in shell history. */
export const readConnectionString = Effect.fn(function* readConnectionString(
  message = 'Connection string'
) {
  if (!process.stdin.isTTY) {
    const piped = yield* Effect.promise(() => Bun.stdin.text())
    if (!piped.trim()) {
      return yield* new UsageError({
        message:
          'No connection string came in. Pipe it in, or run the command in a terminal to paste it.',
      })
    }
    return piped.trim()
  }
  const answer = yield* Effect.promise(() =>
    password({
      message,
      validate: (value) =>
        value?.trim() ? undefined : 'Paste the connection string.',
    })
  )
  if (isCancel(answer)) {
    return yield* new NotAllowed({ message: 'Cancelled.' })
  }
  return answer.trim()
})

// WARN(security): The machine runs vault strings unasked, so only this terminal's yes allows local access, before the test uses it.
const confirmLocalAccess = Effect.fn(function* confirmLocalAccess(
  connectionString: string
) {
  const access = getLocalAccess(connectionString).map(printable)
  if (access.length === 0) {
    return
  }
  const listed = access.map((item) => paint.bold(item)).join(', ')
  if (!process.stdin.isTTY) {
    return yield* new NeedsTerminal({
      message: `This connection uses ${listed} on this computer. Run the command in a terminal to allow it.`,
    })
  }
  const allowed = yield* askInTerminal(
    `Allow this connection to use ${listed} on this computer?`
  )
  if (!allowed) {
    return yield* new NotAllowed({ message: 'Did not allow it.' })
  }
})

const testConnectionString = Effect.gen(function* testConnectionString() {
  const connectionString = yield* readConnectionString()
  const parts = Result.getOrNull(
    Result.try(() => connectionParts.parse(connectionString))
  )
  if (!parts?.type) {
    return yield* new UsageError({
      message:
        'Tamery cannot read this connection string. Start it with its scheme, such as postgres://, mysql:// or mongodb://.',
    })
  }
  yield* confirmLocalAccess(connectionString)
  if (parts.type === ConnectionType.DuckDB && !parts.host) {
    const duckdb = yield* Duckdb
    yield* duckdb.install
  }
  const dialect = getDialect(parts.type)
  yield* enableSshTunnels
  const testing = spinner()
  testing.start('Connecting')
  yield* Effect.andThen(Executor, (executor) =>
    executor.execute({ connectionString, query: PING[dialect] })
  ).pipe(
    Effect.provide(Executors.get(dialect)),
    Effect.mapError(queryFailed),
    Effect.onError(() => Effect.sync(() => testing.error('Could not connect')))
  )
  testing.stop('Connected')
  const { defaultResourceName, displayUrl, isPasswordPopulated, usesSsh } =
    describeConnectionString(connectionString)
  return {
    connectionString,
    defaultName:
      parts.database && parts.database === defaultResourceName
        ? `${displayUrl}/${parts.database}`
        : displayUrl,
    defaultResourceName,
    isPasswordExists: isPasswordPopulated,
    provider: parts.provider,
    type: parts.type,
    usesSsh,
  }
})

const saveLocally = Effect.fn(function* saveLocally(
  connectionId: string,
  connectionString: string,
  resourceName: string | null
) {
  const api = yield* Api
  const vault = yield* Vault
  yield* Effect.all(
    [
      vault.setConnection(connectionId, connectionString),
      api.rpc.connectionsResources.create({
        connectionId,
        id: Bun.randomUUIDv7(),
        name: resourceName,
      }),
    ],
    { concurrency: 'unbounded' }
  )
})

// WARN(security): Any workspace editor names shared connections, and a control character would drive this terminal.
const fetchConnections = Effect.gen(function* fetchConnections() {
  const api = yield* Api
  const messages = yield* api.rpc.connections.sync([])
  return messages.flatMap((message) =>
    message.type === 'delete'
      ? []
      : [
          {
            ...message.value,
            label: message.value.label && printable(message.value.label),
            name: printable(message.value.name),
          },
        ]
  )
})

export const findConnection = Effect.fn(function* findConnection(ref: string) {
  const connections = yield* fetchConnections
  const matches = connections.filter(
    ({ id, name }) => id === ref || name === ref
  )
  const [match] = matches
  if (matches.length === 1 && match) {
    return match
  }
  const list = paint.accent('tamery connection list')
  return yield* new ConnectionNotFound({
    message:
      matches.length === 0
        ? `No connection "${ref}". ${list} shows them.`
        : `Several connections are named "${ref}". Pass its id from ${list}.`,
  })
})

export const listConnections = Effect.gen(function* listConnections() {
  yield* signInFromTerminal
  const fetched = yield* fetchConnections
  const connections = fetched.toSorted(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
  )
  if (connections.length === 0) {
    log.info(
      `No connections yet. Add one with ${paint.accent('tamery connection create')}.`
    )
    return
  }
  const width = Math.max(...connections.map(({ name }) => name.length)) + 3
  for (const { id, label, name, type } of connections) {
    console.log(
      `${paint.dim(id)}  ${paint.bold(name.padEnd(width))}${[type, label].filter(Boolean).join(paint.dim(' · '))}`
    )
  }
})

export const createConnection = Effect.fn(function* createConnection(options: {
  label: string | undefined
  name: string | undefined
  sync: keyof typeof SYNC_OPTIONS
}) {
  const api = yield* Api
  const vault = yield* Vault
  yield* signInFromTerminal
  const syncType = SYNC_OPTIONS[options.sync]
  const tested = yield* testConnectionString
  const id = Bun.randomUUIDv7()
  const name = options.name || tested.defaultName
  yield* api.rpc.connections.create({
    color: null,
    connectionString: connectionSecrets.forSync(
      tested.connectionString,
      syncType
    ),
    id,
    isPasswordExists: tested.isPasswordExists,
    label: options.label || null,
    name,
    provider: tested.provider,
    syncType,
    type: tested.type,
  })
  yield* saveLocally(
    id,
    tested.connectionString,
    tested.defaultResourceName
  ).pipe(
    Effect.onError(() =>
      Effect.andThen(
        Effect.ignoreCause(api.rpc.connections.remove({ id })),
        Effect.ignoreCause(vault.removeConnection(id))
      )
    )
  )
  const analytics = yield* Analytics
  yield* analytics.capture('connection_created', {
    origin: 'cli',
    ssh: tested.usesSsh,
    syncType,
    type: tested.type,
  })
  log.success(`Created ${paint.bold(name)} ${paint.dim(id)}`)
})

export const updateConnection = Effect.fn(function* updateConnection(options: {
  'connection-string': boolean | undefined
  connection: string
  label: string | undefined
  name: string | undefined
}) {
  if (
    !options.name &&
    options.label === undefined &&
    !options['connection-string']
  ) {
    return yield* new UsageError({
      message:
        'Nothing to change. Pass --name, --label or --connection-string.',
    })
  }
  const api = yield* Api
  yield* signInFromTerminal
  const found = yield* findConnection(options.connection)
  const tested = options['connection-string']
    ? yield* testConnectionString
    : null
  yield* api.rpc.connections.update({
    id: found.id,
    ...(options.name && { name: options.name }),
    ...(options.label !== undefined && { label: options.label || null }),
    ...(tested && {
      connectionString: connectionSecrets.forSync(
        tested.connectionString,
        found.syncType
      ),
      isPasswordExists: tested.isPasswordExists,
      provider: tested.provider,
      type: tested.type,
    }),
  })
  if (tested) {
    yield* saveLocally(
      found.id,
      tested.connectionString,
      tested.defaultResourceName
    )
  }
  const analytics = yield* Analytics
  yield* analytics.capture('connection_updated', {
    connection_string: !!tested,
    label: options.label !== undefined,
    name: !!options.name,
    type: tested?.type ?? found.type,
  })
  log.success(`Updated ${paint.bold(options.name || found.name)}`)
})

export const deleteConnection = Effect.fn(function* deleteConnection(options: {
  connection: string
  yes: boolean | undefined
}) {
  const api = yield* Api
  const vault = yield* Vault
  yield* signInFromTerminal
  const found = yield* findConnection(options.connection)
  if (!options.yes) {
    if (!process.stdin.isTTY) {
      return yield* new UsageError({
        message: 'Pass --yes to delete without a terminal to confirm in.',
      })
    }
    const confirmed = yield* askInTerminal(
      `Delete ${paint.bold(found.name)} for everyone in its workspace?`
    )
    if (!confirmed) {
      log.info(`Kept ${paint.bold(found.name)}.`)
      return
    }
  }
  yield* api.rpc.connections.remove({ id: found.id })
  yield* vault.removeConnection(found.id)
  const analytics = yield* Analytics
  yield* analytics.capture('connection_removed', {
    type: found.type,
  })
  log.success(`Deleted ${paint.bold(found.name)}`)
})
