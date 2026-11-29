import { confineDuckdbFiles } from '@tamery/connection/dialects/duckdb/instances'
import { confineSqliteFiles } from '@tamery/connection/dialects/sqlite/client'
import { forwarding } from '@tamery/connection/forwarding'
import { Transactions } from '@tamery/connection/queries/transactions'
import { tunnelForwarding } from '@tamery/connection/ssh/tunnel'
import { toError } from '@tamery/shared/utils'
import { Effect, Result, Schedule } from 'effect'

import { Api } from '../api'
import { hostKeys } from './host-keys'
import { machineIdentity } from './identity'
import type { Approver } from './router'
import { createRouter } from './router'
import { serveMachine } from './server'

const REGISTER_INTERVAL_MS = 5 * 60 * 1000
const MAX_NAME_LENGTH = 100

export interface MachineOptions {
  approver: Approver
  name: string
  onListening?: (url: string) => void
  port: number
  publicUrl: URL | null
  userId: string
}

export const startMachine = Effect.fn(function* startMachine({
  approver,
  name,
  onListening,
  port,
  publicUrl,
  userId,
}: MachineOptions) {
  const api = yield* Api
  forwarding.use((connectionString) =>
    tunnelForwarding(connectionString, hostKeys.confirm(connectionString))
  )
  confineDuckdbFiles()
  confineSqliteFiles()
  const id = machineIdentity.get()
  yield* Effect.addFinalizer(() =>
    Effect.andThen(Transactions, (transactions) => transactions.reset)
  )
  const server = yield* serveMachine({
    port,
    publicUrl,
    router: createRouter({ approver, id, name, userId }),
  })
  const url = `http://127.0.0.1:${server.port}`
  onListening?.(url)
  const register = api.rpc.machines.register({
    id,
    name: name.slice(0, MAX_NAME_LENGTH),
    urls: publicUrl ? [publicUrl.origin, url] : [url],
  })
  const registered = yield* Effect.result(register)
  yield* Effect.forkScoped(
    Effect.schedule(
      Effect.ignore(register),
      Schedule.fixed(REGISTER_INTERVAL_MS)
    )
  )
  return {
    id,
    registerError: Result.isFailure(registered)
      ? toError(registered.failure).message
      : null,
    url,
  }
})
