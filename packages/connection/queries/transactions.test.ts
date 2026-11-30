import { describe, expect, jest, test } from 'bun:test'

import { Dialect } from '@tamery/shared/enums/connection-type'
import { Effect, ManagedRuntime } from 'effect'

import type { QueryExecuteResult, RunOptions, TransactionStatus } from '.'
import { Transactions } from './transactions'

interface TxHandle {
  commit: () => Promise<void>
  execute: (
    query: string,
    values: unknown[],
    options: RunOptions
  ) => Promise<QueryExecuteResult>
  release: () => Promise<void>
  rollback: () => Promise<void>
  status?: () => Promise<TransactionStatus>
}

const runtime = ManagedRuntime.make(Transactions.layer)
const transactions = await runtime.runPromise(Transactions)
const { register } = transactions
const queries = transactions.queries(Dialect.Postgres)

const registerTransaction = (handle: TxHandle, ownerId?: string) =>
  runtime.runPromise(
    register(
      Effect.acquireRelease(
        Effect.succeed({
          commit: Effect.promise(handle.commit),
          execute: (query: string, values: unknown[], options: RunOptions) =>
            Effect.promise(() => handle.execute(query, values, options)),
          rollback: Effect.promise(handle.rollback),
          ...(handle.status && { status: Effect.promise(handle.status) }),
        }),
        () => Effect.promise(handle.release)
      ),
      ownerId
    )
  )

const transactionQueries = {
  commitTransaction: (args: Parameters<typeof queries.commitTransaction>[0]) =>
    runtime.runPromise(queries.commitTransaction(args)),
  executeTransaction: (
    args: Parameters<typeof queries.executeTransaction>[0]
  ) => runtime.runPromise(queries.executeTransaction(args)),
  rollbackTransaction: (
    args: Parameters<typeof queries.rollbackTransaction>[0]
  ) => runtime.runPromise(queries.rollbackTransaction(args)),
  transactionStatus: (args: Parameters<typeof queries.transactionStatus>[0]) =>
    runtime.runPromise(queries.transactionStatus(args)),
}

const spyHandle = () => {
  const calls: string[] = []
  const record = (call: string) => {
    calls.push(call)
    return Promise.resolve()
  }
  const handle: TxHandle = {
    commit: () => record('commit'),
    execute: (query) =>
      record(`execute:${query}`).then(() => ({ duration: 0, result: [] })),
    release: () => record('release'),
    rollback: () => record('rollback'),
  }
  return { calls, handle }
}

describe('transactionQueries', () => {
  test('commits once and releases', async () => {
    const { calls, handle } = spyHandle()
    const txId = await registerTransaction(handle)

    await transactionQueries.commitTransaction({ txId })

    expect(calls).toEqual(['commit', 'release'])
  })

  test('a commit waits for the statement still running on the transaction', async () => {
    const { calls, handle } = spyHandle()
    const statement = Promise.withResolvers<QueryExecuteResult>()
    handle.execute = (query) => {
      calls.push(`execute:${query}`)
      return statement.promise
    }
    const txId = await registerTransaction(handle)
    const running = transactionQueries.executeTransaction({
      query: 'update t set a = 1',
      txId,
      values: [],
    })
    const committing = transactionQueries.commitTransaction({ txId })
    await Bun.sleep(5)
    expect(calls).toEqual(['execute:update t set a = 1'])
    statement.resolve({ duration: 0, result: [] })
    await running
    await committing
    expect(calls).toEqual(['execute:update t set a = 1', 'commit', 'release'])
  })

  test('a second commit reports that nothing is active', async () => {
    const { handle } = spyHandle()
    const txId = await registerTransaction(handle)

    await transactionQueries.commitTransaction({ txId })

    await expect(
      transactionQueries.commitTransaction({ txId })
    ).rejects.toThrow('no longer open')
  })

  test('rollback stays idempotent', async () => {
    const { calls, handle } = spyHandle()
    const txId = await registerTransaction(handle)

    await transactionQueries.rollbackTransaction({ txId })
    await transactionQueries.rollbackTransaction({ txId })

    expect(calls).toEqual(['rollback', 'release'])
  })

  test('an owned transaction rejects another owner', async () => {
    const { calls, handle } = spyHandle()
    const txId = await registerTransaction(handle, 'owner-a')

    await expect(
      transactionQueries.executeTransaction({
        ownerId: 'owner-b',
        query: 'SELECT 1',
        txId,
        values: [],
      })
    ).rejects.toThrow('no longer open')

    await transactionQueries.executeTransaction({
      ownerId: 'owner-a',
      query: 'SELECT 1',
      txId,
      values: [],
    })

    expect(calls).toEqual(['execute:SELECT 1'])

    await transactionQueries.rollbackTransaction({ ownerId: 'owner-a', txId })
  })

  test('a commit answers success when closing the connection fails', async () => {
    const { calls, handle } = spyHandle()
    const txId = await registerTransaction({
      ...handle,
      release: () => Promise.reject(new Error('close failed')),
    })

    await transactionQueries.commitTransaction({ txId })

    expect(calls).toEqual(['commit'])
  })

  test('a reset releases every transaction when one close fails', async () => {
    const failing = spyHandle()
    const kept = spyHandle()
    await registerTransaction({
      ...failing.handle,
      release: () => Promise.reject(new Error('close failed')),
    })
    await registerTransaction(kept.handle)

    await runtime.runPromise(transactions.reset)

    expect(kept.calls).toEqual(['rollback', 'release'])
  })

  test('a session whose transaction ended is released without a rollback', async () => {
    const { calls, handle } = spyHandle()
    let status: TransactionStatus = 'failed'
    const txId = await registerTransaction(
      { ...handle, status: () => Promise.resolve(status) },
      'owner-a'
    )

    expect(await transactionQueries.transactionStatus({ txId })).toBe('ended')
    expect(
      await transactionQueries.transactionStatus({ ownerId: 'owner-a', txId })
    ).toBe('failed')
    expect(calls).toEqual([])

    status = 'ended'
    expect(
      await transactionQueries.transactionStatus({ ownerId: 'owner-a', txId })
    ).toBe('ended')
    expect(calls).toEqual(['release'])
    await expect(
      transactionQueries.commitTransaction({ ownerId: 'owner-a', txId })
    ).rejects.toThrow('no longer open')
  })
})

test('a statement running past the idle timeout keeps its transaction', async () => {
  jest.useFakeTimers()
  try {
    const { calls, handle } = spyHandle()
    const finished = Promise.withResolvers<null>()
    const txId = await registerTransaction({
      ...handle,
      execute: async (query) => {
        calls.push(`execute:${query}`)
        await finished.promise
        return { duration: 0, result: [] }
      },
    })

    const running = transactionQueries.executeTransaction({
      query: 'UPDATE big',
      txId,
      values: [],
    })
    jest.advanceTimersByTime(60 * 60_000)
    finished.resolve(null)
    await running
    await transactionQueries.commitTransaction({ txId })

    expect(calls).toEqual(['execute:UPDATE big', 'commit', 'release'])
  } finally {
    jest.useRealTimers()
  }
})

test('disposing the runtime rolls back and releases open transactions', async () => {
  const owner = ManagedRuntime.make(Transactions.layer)
  const { calls, handle } = spyHandle()
  await owner.runPromise(
    Effect.andThen(Transactions, (tx) =>
      tx.register(
        Effect.acquireRelease(
          Effect.succeed({
            commit: Effect.promise(handle.commit),
            execute: () => Effect.succeed({ duration: 0, result: [] }),
            rollback: Effect.promise(handle.rollback),
          }),
          () => Effect.promise(handle.release)
        )
      )
    )
  )

  await owner.dispose()

  expect(calls).toEqual(['rollback', 'release'])
})
