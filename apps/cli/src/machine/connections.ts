import { connectionParts } from '@tamery/connection/connection-parts'
import { readConnectionString } from '@tamery/connection/parse-connection-string'
import { connectionSecrets } from '@tamery/connection/secrets'
import { getSshTunnel } from '@tamery/connection/ssh/params'
import {
  describeConnectionString,
  FILE_PARAMS,
  resourceConnectionString,
} from '@tamery/connection/utils'
import type { ConnectionInput } from '@tamery/query-proxy'
import type { Dialect } from '@tamery/shared/enums/connection-type'
import {
  ConnectionType,
  getDialect,
} from '@tamery/shared/enums/connection-type'
import { BadRequest, NotFound } from '@tamery/shared/errors/http'
import { NeedsSecrets, Unconfirmed } from '@tamery/shared/errors/machine'
import { ALL_SECRET_FIELDS } from '@tamery/shared/machine'
import { SafeURL } from '@tamery/shared/net/safe-url'
import { Context, Effect, Layer, Predicate, Result } from 'effect'

import { Api } from '../api'
import { Vault } from '../vault'
import { Duckdb } from './duckdb'
import { fromVault } from './errors'

const FRESH_MS = 60 * 1000

interface ServerCopy {
  checkedAt: number
  connectionString: string | null
  isPasswordExists: boolean
  updatedAt: Date | null
}

const LOCAL_ONLY: ServerCopy = {
  checkedAt: 0,
  connectionString: null,
  isPasswordExists: false,
  updatedAt: null,
}

export const getLocalAccess = (connectionString: string) => {
  const parts = connectionParts.parse(connectionString)
  const { database, host, type } = parts
  const { searchParams } = readConnectionString(connectionString)
  const tunnel = getSshTunnel(searchParams)
  return [
    (type === ConnectionType.SQLite || type === ConnectionType.DuckDB) && !host
      ? `the file ${database}`
      : null,
    ...FILE_PARAMS.map((param) =>
      searchParams.has(param) ? `${param} ${searchParams.get(param)}` : null
    ),
    describeConnectionString(connectionString).usesMachineCredentials
      ? `its ${searchParams.get('authmechanism')?.toUpperCase()} credentials for ${host}`
      : null,
    // WARN(engine): A missing `ssh_auth`, `ssh_port` or `ssh_user` falls to the agent or `~/.ssh/config`, so never show a fixed default.
    tunnel &&
      `SSH (${[tunnel.auth, tunnel.keyPath].filter(Boolean).join(' ')}) as ${tunnel.user || 'the default user'} to ${tunnel.host}${tunnel.port ? `:${tunnel.port}` : ' on the default port'}, on to ${host}:${connectionParts.port(parts)}`,
  ].filter((access) => access !== null)
}

// WARN(security): Any change but the database or a secret re-asks for all access, since a proxy, TLS or port change sends the same file, keys or login elsewhere.
const getUnconfirmedAccess = (before: string | null, after: string) => {
  const access = getLocalAccess(after)
  if (!before || !connectionSecrets.isSameServer(before, after)) {
    return access
  }
  const known = getLocalAccess(before)
  return access.filter((item) => !known.includes(item))
}

// WARN(security): A teammate runs only the server the owner saved here, as the machine's network is the owner's.
const isUnconfirmed = (
  local: string | null,
  server: string | null,
  isTeammate: boolean
) =>
  isTeammate
    ? !(local && (!server || connectionSecrets.isSameServer(local, server))) ||
      (!!server && getUnconfirmedAccess(local, server).length > 0)
    : !!server && getUnconfirmedAccess(local, server).length > 0

const make = Effect.gen(function* makeConnections() {
  const api = yield* Api
  const duckdb = yield* Duckdb
  const vault = yield* Vault
  const serverCopies = new Map<string, ServerCopy>()

  const getServerCopy = Effect.fn(function* getServerCopy(
    connectionId: string,
    hasLocal: boolean
  ) {
    const cached = serverCopies.get(connectionId) ?? null
    if (cached && Date.now() - cached.checkedAt < FRESH_MS) {
      return cached
    }
    const result = yield* Effect.result(
      api.rpc.ResolveConnection({
        id: connectionId,
        ...(cached?.updatedAt && { version: cached.updatedAt }),
      })
    )
    if (Result.isFailure(result)) {
      const cause = result.failure
      const signedOut = Predicate.isTagged(cause, 'Unauthorized')
      const fallback = cached ?? (hasLocal ? LOCAL_ONLY : null)
      if (signedOut || !fallback) {
        return yield* Effect.die(cause)
      }
      return fallback
    }
    const resolved = result.success
    if (resolved.status === 'not-found') {
      serverCopies.delete(connectionId)
      yield* fromVault(vault.removeConnection(connectionId))
      return yield* new NotFound({
        message: 'This connection is not in your account.',
      })
    }
    const kept = resolved.status === 'unchanged' ? cached : null
    const copy: ServerCopy = {
      ...(resolved.status === 'modified' ? resolved : (kept ?? LOCAL_ONLY)),
      checkedAt: Date.now(),
    }
    serverCopies.set(connectionId, copy)
    return copy
  })

  return {
    resolve: Effect.fn(function* resolve(
      input: ConnectionInput,
      dialect: Dialect,
      isTeammate = false
    ) {
      if (!('connectionId' in input)) {
        return yield* new BadRequest({
          message: 'The machine runs saved connections only.',
        })
      }
      const { connectionId } = input
      const local = yield* fromVault(vault.connection(connectionId))
      const server = yield* getServerCopy(connectionId, !!local)
      const known = server.connectionString ?? local
      if (!known) {
        return yield* new NeedsSecrets({
          connectionId,
          fields: ALL_SECRET_FIELDS,
        })
      }
      // WARN(security): Approval reads a string as its own connection type, so SQLite under another dialect's name would open a file unasked.
      const { host, type } = connectionParts.parse(known)
      if (!type || getDialect(type) !== dialect) {
        return yield* new BadRequest({
          message: `This connection does not run as ${dialect}.`,
        })
      }
      // WARN(security): Any workspace editor can change the server's copy, so a file or machine login it names runs only as saved here.
      if (isUnconfirmed(local, server.connectionString, isTeammate)) {
        return yield* new Unconfirmed({ connectionId })
      }
      const connectionString =
        server.connectionString && local
          ? connectionSecrets.restore(server.connectionString, {
              isPasswordExists: server.isPasswordExists,
              local,
            })
          : known
      const url = new SafeURL(connectionString)
      const missing = [
        ...(server.isPasswordExists && !url.password ? ['password'] : []),
        ...connectionSecrets.missing(url.searchParams),
      ]
      if (missing.length > 0) {
        return yield* new NeedsSecrets({ connectionId, fields: missing })
      }
      if (type === ConnectionType.DuckDB && !host) {
        yield* duckdb.install.pipe(
          Effect.mapError(({ message }) => new BadRequest({ message }))
        )
      }
      return input.resourceName
        ? resourceConnectionString(connectionString, input.resourceName)
        : connectionString
    }),
    save: Effect.fn(function* save(
      {
        connectionId,
        connectionString,
      }: {
        connectionId: string
        connectionString: string
      },
      confirm: (access: string[]) => Effect.Effect<boolean>
    ) {
      // WARN(security): `resolve` trusts a local copy while the API is down, so only a connection the API confirms right now gets one.
      serverCopies.delete(connectionId)
      const { isPasswordExists } = yield* getServerCopy(connectionId, false)
      const previous = yield* fromVault(vault.connection(connectionId))
      const next = previous
        ? connectionSecrets.restore(connectionString, {
            isPasswordExists,
            local: previous,
          })
        : connectionString
      const added = getUnconfirmedAccess(previous, next)
      if (added.length > 0 && !(yield* confirm(added))) {
        return false
      }
      yield* fromVault(vault.setConnection(connectionId, next))
      return true
    }),
  }
})

export class Connections extends Context.Service<
  Connections,
  Effect.Success<typeof make>
>()('cli/Connections') {
  static readonly layer = Layer.effect(this, make)
}
