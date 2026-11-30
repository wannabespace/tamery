import { randomUUID } from 'node:crypto'

import type { Dialect } from '@tamery/shared/enums/connection-type'
import { logDriverError } from '@tamery/shared/sanitize-log'
import {
  Cause,
  Context,
  Effect,
  Exit,
  FiberMap,
  Latch,
  Layer,
  Scope,
} from 'effect'

import type { QueryExecuteResult, RunOptions, TransactionStatus } from '.'
import type { DriverError } from '../errors/errors'
import { toDriverError } from '../errors/to-driver-error'

export interface TxHandle {
  execute: (
    query: string,
    values: unknown[],
    options: RunOptions
  ) => Effect.Effect<QueryExecuteResult, DriverError>
  commit: Effect.Effect<void, DriverError>
  rollback: Effect.Effect<void, DriverError>
  status?: Effect.Effect<TransactionStatus, DriverError>
}

interface OwnedTx {
  handle: TxHandle
  idle: Latch.Latch
  ownerId?: string
  running: number
  scope: Scope.Closeable
  txId: string
}

const IDLE_TX_TIMEOUT_MINUTES = 15

const TRANSACTION_GONE = `The transaction is no longer open. One left idle for ${IDLE_TX_TIMEOUT_MINUTES} minutes, or open during a Tamery update, rolls back.`

const gone = (dialect: Dialect) =>
  Effect.fail(toDriverError(dialect, new Error(TRANSACTION_GONE)))

const owned = (entry: OwnedTx, ownerId?: string) =>
  !entry.ownerId || ownerId === entry.ownerId

const make = Effect.gen(function* makeTransactions() {
  const active = new Map<string, OwnedTx>()
  const idleTimers = yield* FiberMap.make<string>()

  // WARN: A failed close is only logged: the transaction already ended, so its commit or rollback stays the answer, and `reset` still reaches every other entry.
  const release = (entry: OwnedTx) =>
    FiberMap.remove(idleTimers, entry.txId).pipe(
      Effect.andThen(Scope.close(entry.scope, Exit.void)),
      Effect.catchCause((cause) =>
        Effect.sync(() => {
          for (const error of Cause.prettyErrors(cause)) {
            logDriverError(error)
          }
        })
      )
    )

  const expire = (txId: string) =>
    Effect.suspend(() => {
      const entry = active.get(txId)
      if (!entry || entry.running > 0) {
        return Effect.void
      }
      active.delete(txId)
      return Effect.ignoreCause(entry.handle.rollback).pipe(
        Effect.andThen(Scope.close(entry.scope, Exit.void))
      )
    }).pipe(Effect.uninterruptible)

  const keepAlive = (entry: OwnedTx) =>
    entry.running > 0
      ? FiberMap.remove(idleTimers, entry.txId)
      : FiberMap.run(
          idleTimers,
          entry.txId,
          Effect.sleep(`${IDLE_TX_TIMEOUT_MINUTES} minutes`).pipe(
            Effect.andThen(expire(entry.txId))
          )
        ).pipe(Effect.asVoid)

  const requireTransaction = (
    dialect: Dialect,
    txId: string,
    ownerId?: string
  ) => {
    const entry = active.get(txId)
    return entry && owned(entry, ownerId)
      ? Effect.succeed(entry)
      : gone(dialect)
  }

  const dispose = (txId: string, ownerId?: string) => {
    const entry = active.get(txId)
    if (!entry || !owned(entry, ownerId)) {
      return
    }
    active.delete(txId)
    return entry
  }

  // WARN: The handle's connection is acquired in the transaction's scope; closing that scope is the only release, so commit and rollback wait for the statements running on it (`idle`). Every call on a held connection is uninterruptible: a client disconnect interrupts its handler, and an abandoned BEGIN or COMMIT would release that connection mid-statement, or a cancelled statement abort the transaction. An explicit `cancel` still stops a statement: `RunningQueries` forks it interruptible.
  const register = Effect.fn(function* register(
    acquire: Effect.Effect<TxHandle, DriverError, Scope.Scope>,
    ownerId?: string
  ) {
    const scope = yield* Scope.make()
    const handle = yield* acquire.pipe(
      Scope.provide(scope),
      Effect.onError((cause) => Scope.close(scope, Exit.failCause(cause)))
    )
    const entry: OwnedTx = {
      handle,
      idle: Latch.makeUnsafe(true),
      ownerId,
      running: 0,
      scope,
      txId: randomUUID(),
    }
    active.set(entry.txId, entry)
    yield* keepAlive(entry)
    return entry.txId
  }, Effect.uninterruptible)

  const commitTransactionOf = (dialect: Dialect) =>
    Effect.fn(function* commitTransaction({
      ownerId,
      txId,
    }: {
      txId: string
      ownerId?: string
    }) {
      const entry = dispose(txId, ownerId)
      if (!entry) {
        return yield* gone(dialect)
      }
      yield* Latch.await(entry.idle)
      yield* entry.handle.commit.pipe(Effect.ensuring(release(entry)))
    }, Effect.uninterruptible)

  const executeTransactionOf = (dialect: Dialect) =>
    Effect.fn(function* executeTransaction({
      ownerId,
      query,
      txId,
      values,
      ...options
    }: {
      txId: string
      query: string
      values: unknown[]
      ownerId?: string
    } & RunOptions) {
      const entry = yield* requireTransaction(dialect, txId, ownerId)
      entry.running += 1
      Latch.closeUnsafe(entry.idle)
      yield* keepAlive(entry)
      return yield* entry.handle.execute(query, values, options).pipe(
        Effect.ensuring(
          Effect.suspend(() => {
            entry.running -= 1
            if (entry.running === 0) {
              Latch.openUnsafe(entry.idle)
            }
            return keepAlive(entry)
          })
        )
      )
    }, Effect.uninterruptible)

  const rollbackTransaction = Effect.fn(function* rollbackTransaction({
    ownerId,
    txId,
  }: {
    txId: string
    ownerId?: string
  }) {
    const entry = dispose(txId, ownerId)
    if (entry) {
      yield* Latch.await(entry.idle)
      yield* entry.handle.rollback.pipe(Effect.ensuring(release(entry)))
    }
  }, Effect.uninterruptible)

  const transactionStatus = Effect.fn(function* transactionStatus({
    ownerId,
    txId,
  }: {
    txId: string
    ownerId?: string
  }) {
    const entry = active.get(txId)
    if (!entry || !owned(entry, ownerId)) {
      return 'ended' as const
    }
    const status = entry.handle.status ? yield* entry.handle.status : 'open'
    const ended = status === 'ended' && dispose(txId, ownerId)
    if (ended) {
      yield* release(ended)
    }
    return status
  }, Effect.uninterruptible)

  const reset = Effect.suspend(() => {
    const entries = [...active.values()]
    active.clear()
    return Effect.forEach(
      entries,
      (entry) =>
        Effect.ignoreCause(entry.handle.rollback).pipe(
          Effect.andThen(release(entry))
        ),
      { concurrency: 'unbounded', discard: true }
    )
  })

  return {
    queries: (dialect: Dialect) => ({
      commitTransaction: commitTransactionOf(dialect),
      executeTransaction: executeTransactionOf(dialect),
      rollbackTransaction,
      transactionStatus,
    }),
    register,
    reset,
  }
})

export class Transactions extends Context.Service<
  Transactions,
  Effect.Success<typeof make>
>()('connection/Transactions') {
  static readonly layer = Layer.effect(this, make)
}
