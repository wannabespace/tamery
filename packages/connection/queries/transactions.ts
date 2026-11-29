import { randomUUID } from 'node:crypto'

import { Context, Effect, Exit, FiberMap, Layer, Scope } from 'effect'

import type { QueryExecuteResult, RunOptions, TransactionStatus } from '.'

export interface TxHandle {
  execute: (
    query: string,
    values: unknown[],
    options: RunOptions
  ) => Effect.Effect<QueryExecuteResult, Error>
  commit: Effect.Effect<void, Error>
  rollback: Effect.Effect<void, Error>
  status?: Effect.Effect<TransactionStatus, Error>
}

interface OwnedTx {
  handle: TxHandle
  ownerId?: string
  running: number
  scope: Scope.Closeable
  txId: string
}

const IDLE_TX_TIMEOUT_MINUTES = 15

const TRANSACTION_GONE = `The transaction is no longer open. One left idle for ${IDLE_TX_TIMEOUT_MINUTES} minutes, or open during a Tamery update, rolls back.`

const owned = (entry: OwnedTx, ownerId?: string) =>
  !entry.ownerId || ownerId === entry.ownerId

const make = Effect.gen(function* makeTransactions() {
  const active = new Map<string, OwnedTx>()
  const idleTimers = yield* FiberMap.make<string>()

  const release = (entry: OwnedTx) =>
    FiberMap.remove(idleTimers, entry.txId).pipe(
      Effect.andThen(Scope.close(entry.scope, Exit.void))
    )

  const expire = (txId: string) =>
    Effect.suspend(() => {
      const entry = active.get(txId)
      if (!entry) {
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

  const requireTransaction = (txId: string, ownerId?: string) => {
    const entry = active.get(txId)
    return entry && owned(entry, ownerId)
      ? Effect.succeed(entry)
      : Effect.fail(new Error(TRANSACTION_GONE))
  }

  const dispose = (txId: string, ownerId?: string) => {
    const entry = active.get(txId)
    if (!entry || !owned(entry, ownerId)) {
      return
    }
    active.delete(txId)
    return entry
  }

  // WARN: The handle's connection is acquired in the transaction's scope; closing that scope is the only release.
  const register = Effect.fn(function* register(
    acquire: Effect.Effect<TxHandle, Error, Scope.Scope>,
    ownerId?: string
  ) {
    const scope = yield* Scope.make()
    const handle = yield* acquire.pipe(
      Scope.provide(scope),
      Effect.onError((cause) => Scope.close(scope, Exit.failCause(cause)))
    )
    const entry: OwnedTx = {
      handle,
      ownerId,
      running: 0,
      scope,
      txId: randomUUID(),
    }
    active.set(entry.txId, entry)
    yield* keepAlive(entry)
    return entry.txId
  })

  const commitTransaction = Effect.fn(function* commitTransaction({
    ownerId,
    txId,
  }: {
    txId: string
    ownerId?: string
  }) {
    const entry = dispose(txId, ownerId)
    if (!entry) {
      return yield* Effect.fail(new Error(TRANSACTION_GONE))
    }
    yield* entry.handle.commit.pipe(Effect.ensuring(release(entry)))
  })

  const executeTransaction = Effect.fn(function* executeTransaction({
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
    const entry = yield* requireTransaction(txId, ownerId)
    entry.running += 1
    yield* keepAlive(entry)
    return yield* entry.handle.execute(query, values, options).pipe(
      Effect.ensuring(
        Effect.suspend(() => {
          entry.running -= 1
          return keepAlive(entry)
        })
      )
    )
  })

  const rollbackTransaction = Effect.fn(function* rollbackTransaction({
    ownerId,
    txId,
  }: {
    txId: string
    ownerId?: string
  }) {
    const entry = dispose(txId, ownerId)
    if (entry) {
      yield* entry.handle.rollback.pipe(Effect.ensuring(release(entry)))
    }
  })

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
  })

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
    queries: {
      commitTransaction,
      executeTransaction,
      rollbackTransaction,
      transactionStatus,
    },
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
