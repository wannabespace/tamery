import { confineDuckdbFiles } from '@tamery/connection/dialects/duckdb/instances'
import { confineSqliteFiles } from '@tamery/connection/dialects/sqlite/client'
import { Transactions } from '@tamery/connection/queries/transactions'
import { installSshTunnels } from '@tamery/connection/ssh/tunnel'
import { toError } from '@tamery/shared/utils'
import { Effect, Result, Schedule } from 'effect'

import { Api } from '../api'
import type { Approver } from './handlers'
import { hostKeys } from './host-keys'
import { machineIdentity } from './identity'
import { holdLink, linkKeys } from './link'
import { serveMachine } from './server'

const REGISTER_INTERVAL_MS = 5 * 60 * 1000
const MAX_NAME_LENGTH = 100

export interface MachineOptions {
  approver: Approver
  name: string
  onListening?: (url: string) => void
  onRegistered?: (registerError: string | null) => void
  port: number
  publicUrl: URL | null
  userId: string
}

export const startMachine = Effect.fn(function* startMachine({
  approver,
  name,
  onListening,
  onRegistered,
  port,
  publicUrl,
  userId,
}: MachineOptions) {
  const api = yield* Api
  yield* installSshTunnels(hostKeys.confirm)
  confineDuckdbFiles()
  confineSqliteFiles()
  const id = machineIdentity.get()
  const keys = linkKeys.get()
  yield* Effect.addFinalizer(() =>
    Effect.andThen(Transactions, (transactions) => transactions.reset)
  )
  const server = yield* serveMachine({
    machine: { approver, id, linkKey: keys.publicKey, name, userId },
    port,
    publicUrl,
  })
  const url = `http://127.0.0.1:${server.port}`
  onListening?.(url)
  const register = api.rpc
    .RegisterMachine({
      id,
      name: name.slice(0, MAX_NAME_LENGTH),
      urls: publicUrl ? [publicUrl.origin, url] : [url],
    })
    .pipe(
      Effect.result,
      Effect.map((registered) =>
        Result.isFailure(registered)
          ? toError(registered.failure).message
          : null
      )
    )
  const registerError = yield* register
  yield* Effect.forkScoped(
    Effect.schedule(
      Effect.tap(register, (error) => Effect.sync(() => onRegistered?.(error))),
      Schedule.fixed(REGISTER_INTERVAL_MS)
    )
  )
  // WARN(race): After the first registration, since the API links only a machine registered to this account.
  yield* Effect.forkScoped(holdLink({ answer: server.answerRpc, id, keys }))
  return {
    id,
    registerError,
    url,
  }
})
