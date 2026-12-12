import { confineDuckdbFiles } from '@tamery/connection/dialects/duckdb/instances'
import { confineSqliteFiles } from '@tamery/connection/dialects/sqlite/client'
import { Transactions } from '@tamery/connection/queries/transactions'
import { installSshTunnels } from '@tamery/connection/ssh/tunnel'
import { toError } from '@tamery/shared/utils'
import { Effect, Result, Schedule } from 'effect'

import { Api } from '../api'
import { Vault } from '../vault'
import type { Approver, MachineAgents } from './handlers'
import { hostKeys } from './host-keys'
import { machineIdentity } from './identity'
import { holdLink } from './link'
import { serveMachine } from './server'

const REGISTER_INTERVAL_MS = 5 * 60 * 1000
const MAX_NAME_LENGTH = 100

export interface MachineOptions {
  agents?: MachineAgents | null
  approver: Approver
  name: string
  onListening?: (url: string) => void
  onRegistered?: (registerError: string | null) => void
  port: number
  publicUrl: URL | null
  userId: string
}

export const startMachine = Effect.fn(function* startMachine({
  agents = null,
  approver,
  name,
  onListening,
  onRegistered,
  port,
  publicUrl,
  userId,
}: MachineOptions) {
  const api = yield* Api
  const vault = yield* Vault
  yield* installSshTunnels(hostKeys.confirm)
  confineDuckdbFiles()
  confineSqliteFiles()
  const id = machineIdentity.get()
  // WARN(engine): An unreadable link key turns off only the link; this computer and \`--public-url\` still reach the machine.
  const linkKeys = yield* Effect.result(vault.linkKey)
  const keys = Result.isSuccess(linkKeys) ? linkKeys.success : null
  yield* Effect.addFinalizer(() =>
    Effect.andThen(Transactions, (transactions) => transactions.reset)
  )
  const server = yield* serveMachine({
    linkKey: keys?.publicKey ?? null,
    machine: { agents, approver, id, name, userId },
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
  if (keys && server.answerLink) {
    yield* Effect.forkScoped(holdLink({ answer: server.answerLink, id, keys }))
  }
  return {
    id,
    linkError: Result.isFailure(linkKeys)
      ? toError(linkKeys.failure).message
      : null,
    registerError,
    url,
  }
})
