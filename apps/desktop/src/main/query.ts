import '@tamery/shared/arktype-config'
import process from 'node:process'

import { Executors } from '@tamery/connection/dialects'
import type { DriverError } from '@tamery/connection/errors/errors'
import { forwarding } from '@tamery/connection/forwarding'
import type { QueryExecutor } from '@tamery/connection/queries/executor'
import { Executor, toQueryOutcome } from '@tamery/connection/queries/executor'
import { queryRuntime } from '@tamery/connection/queries/executors'
import { Transactions } from '@tamery/connection/queries/transactions'
import type { ConfirmHostKey } from '@tamery/connection/ssh/host-key'
import { tunnelForwarding } from '@tamery/connection/ssh/tunnel'
import { isConnectionError } from '@tamery/shared/connections'
import type { Dialect } from '@tamery/shared/enums/connection-type'
import { logDriverError } from '@tamery/shared/sanitize-log'
import { Effect } from 'effect'

import type { CopyDatabaseRequest } from './copy-database'
import { copyDatabase } from './copy-database'

export type QueryProcessRequest =
  | {
      type: 'call'
      id: number
      dialect: Dialect
      method: keyof QueryExecutor
      args: unknown
    }
  | { type: 'hostKey'; hostKeyId: number; trusted: boolean }
  | { type: 'resetTransactions' }
  | { type: 'copyDatabase'; id: number; request: CopyDatabaseRequest }
  | { type: 'cancelCopy'; copyId: string }

export type QueryProcessReply =
  | { type: 'result'; id: number; result: unknown }
  | { type: 'error'; id: number; error: string }
  | {
      type: 'hostKey'
      hostKeyId: number
      prompt: Parameters<ConfirmHostKey>[0]
    }
  | { type: 'copyLog'; id: number; line: string }

const reply = (message: QueryProcessReply) =>
  process.parentPort.postMessage(message)

const hostKeyAnswers = new Map<number, (trusted: boolean) => void>()
const copies = new Map<string, AbortController>()
let nextHostKeyId = 0

const perform = async (
  data: Extract<QueryProcessRequest, { type: 'call' | 'copyDatabase' }>
) => {
  if (data.type === 'call') {
    return queryRuntime.runPromise(
      toQueryOutcome(
        Effect.andThen(Executor, (executor) =>
          (
            executor[data.method] as (
              args: unknown
            ) => Effect.Effect<unknown, DriverError>
          )(data.args)
        ).pipe(Effect.provide(Executors.get(data.dialect)))
      )
    )
  }
  const controller = new AbortController()
  copies.set(data.request.id, controller)
  await copyDatabase(
    data.request,
    (line) => reply({ id: data.id, line, type: 'copyLog' }),
    controller.signal
  ).finally(() => copies.delete(data.request.id))
  return null
}

forwarding.use((connectionString) =>
  tunnelForwarding(connectionString, (prompt) => {
    const hostKeyId = nextHostKeyId
    nextHostKeyId += 1
    const answer = Promise.withResolvers<boolean>()
    hostKeyAnswers.set(hostKeyId, answer.resolve)
    reply({ hostKeyId, prompt, type: 'hostKey' })
    return answer.promise
  })
)

process.parentPort.on(
  'message',
  async ({ data }: { data: QueryProcessRequest }) => {
    if (data.type === 'resetTransactions') {
      await queryRuntime.runPromise(
        Effect.andThen(Transactions, (transactions) => transactions.reset)
      )
      return
    }
    if (data.type === 'cancelCopy') {
      copies.get(data.copyId)?.abort()
      return
    }
    if (data.type === 'hostKey') {
      hostKeyAnswers.get(data.hostKeyId)?.(data.trusted)
      hostKeyAnswers.delete(data.hostKeyId)
      return
    }
    try {
      reply({ id: data.id, result: await perform(data), type: 'result' })
    } catch (error) {
      reply({
        error: error instanceof Error ? error.message : String(error),
        id: data.id,
        type: 'error',
      })
    }
  }
)

process.on('uncaughtException', (error) => {
  if (isConnectionError(error)) {
    logDriverError(error)
    return
  }
  throw error
})

process.on('unhandledRejection', (reason) => {
  if (isConnectionError(reason)) {
    logDriverError(reason)
    return
  }
  throw reason
})
