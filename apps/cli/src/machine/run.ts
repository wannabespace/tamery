import { confineDuckdbFiles } from '@tamery/connection/dialects/duckdb/instances'
import { confineSqliteFiles } from '@tamery/connection/dialects/sqlite/client'
import { forwarding } from '@tamery/connection/forwarding'
import { queryRuntime } from '@tamery/connection/queries/executors'
import { Transactions } from '@tamery/connection/queries/transactions'
import { tunnelForwarding } from '@tamery/connection/ssh/tunnel'
import { silently, toError } from '@tamery/shared/utils'
import { Result } from 'better-result'
import { Effect } from 'effect'

import { api } from '../api'
import { hostKeys } from './host-keys'
import { machineIdentity } from './identity'
import type { Approver } from './router'
import { createRouter } from './router'
import { serveMachine } from './server'

const REGISTER_INTERVAL_MS = 5 * 60 * 1000
const MAX_NAME_LENGTH = 100

export const runMachine = async ({
  approver,
  name,
  onListening,
  port,
  publicUrl,
  userId,
}: {
  approver: Approver
  name: string
  onListening?: (url: string) => void
  port: number
  publicUrl: URL | null
  userId: string
}) => {
  forwarding.use((connectionString) =>
    tunnelForwarding(connectionString, hostKeys.confirm(connectionString))
  )
  confineDuckdbFiles()
  confineSqliteFiles()
  const id = machineIdentity.get()
  const server = await serveMachine({
    port,
    publicUrl,
    router: createRouter({ approver, id, name, userId }),
  })
  const url = `http://127.0.0.1:${server.port}`
  onListening?.(url)
  const register = () =>
    api.machines.register({
      id,
      name: name.slice(0, MAX_NAME_LENGTH),
      urls: publicUrl ? [publicUrl.origin, url] : [url],
    })
  const registered = await Result.tryPromise(register)
  const heartbeat = setInterval(() => silently(register), REGISTER_INTERVAL_MS)
  return {
    id,
    registerError: registered.isErr()
      ? toError(registered.error.cause).message
      : null,
    stop: async () => {
      clearInterval(heartbeat)
      await server.stop()
      await queryRuntime.runPromise(
        Effect.andThen(Transactions, (transactions) => transactions.reset)
      )
    },
    url,
  }
}
