import { createRequire } from 'node:module'

import type * as ShellParser from '@mongodb-js/shell-bson-parser'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { SafeURL } from '@tamery/shared/safe-url'
import { Effect } from 'effect'
import type * as Mongo from 'mongodb'

import { forwarding } from '../../forwarding'
import { driverCall } from '../../queries/driver'
import { perConnection } from '../../queries/per-connection'
import { deleteSshParams } from '../../ssh/params'
import { socksProxy } from '../../ssh/socks'

const require = createRequire(import.meta.url)

export const mongodb = require('mongodb') as typeof Mongo

// WARN: Its ESM wrapper loses every export under Bun, so it loads through `require`.
export const { parse: parseShellValue } =
  require('@mongodb-js/shell-bson-parser') as typeof ShellParser

const DEFAULT_SERVER_SELECTION_TIMEOUT_MS = 10_000

const openClient = Effect.fn(function* openClient(connectionString: string) {
  const tunnel = yield* forwarding.open(Dialect.MongoDB, connectionString)
  const url = new SafeURL(connectionString)
  deleteSshParams(url.searchParams)
  const setsOwnTimeout = [...url.searchParams.keys()].some(
    (key) => key.toLowerCase() === 'serverselectiontimeoutms'
  )
  if (!setsOwnTimeout) {
    url.searchParams.set(
      'serverSelectionTimeoutMS',
      String(DEFAULT_SERVER_SELECTION_TIMEOUT_MS)
    )
  }
  // WARN: The driver dials every member itself, so a tunnel or the proxy's guard must be a SOCKS proxy, not one forwarded socket.
  const proxy =
    tunnel &&
    (yield* Effect.promise(() =>
      socksProxy((target) => tunnel.socketTo(target))
    ))
  const client = yield* driverCall(Dialect.MongoDB, () =>
    Promise.resolve(
      new mongodb.MongoClient(url.toString(), {
        appName: 'Tamery',
        ...proxy?.options,
      })
    )
  )
  yield* driverCall(Dialect.MongoDB, () => client.connect()).pipe(
    Effect.onError(() => Effect.sync(() => proxy?.close()))
  )
  if (proxy) {
    yield* Effect.addFinalizer(() => Effect.sync(() => proxy.close()))
  }
  return client
})

export const makeClients = perConnection((connectionString) =>
  Effect.acquireRelease(openClient(connectionString), (client) =>
    Effect.orDie(driverCall(Dialect.MongoDB, () => client.close()))
  )
)
