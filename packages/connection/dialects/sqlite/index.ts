import { Dialect, Provider } from '@tamery/shared/enums/connection-type'
import {
  endsTransaction,
  leavesTransactionOpen,
  readsOnly,
  unwrapTransaction,
} from '@tamery/sql'
import { Effect } from 'effect'

import { getProviderOfScheme } from '../../connection-parts'
import { readConnectionString } from '../../parse-connection-string'
import type { Executor } from '../../queries'
import { driverCall, driverFailure } from '../../queries/driver'
import type { TxHandle } from '../../queries/transactions'
import { Transactions } from '../../queries/transactions'
import { d1Transport } from './d1'
import { fileTransport } from './file'
import { libsqlTransport } from './libsql'
import type { RunStatements, SqliteTransaction, SqliteTransport } from './run'
import { runTimed, SQLITE, statementTexts } from './run'

const SERVER_TRANSPORTS: Partial<Record<Provider, SqliteTransport>> = {
  [Provider.CloudflareD1]: d1Transport,
  [Provider.Turso]: libsqlTransport,
}

const getTransport = (connectionString: string) => {
  const { host, scheme } = readConnectionString(connectionString)
  if (!host) {
    return fileTransport
  }
  const provider = getProviderOfScheme(scheme)
  const transport = provider && SERVER_TRANSPORTS[provider]
  if (!transport) {
    throw new Error(
      `Tamery cannot tell which provider serves this SQLite server: its string starts with ${scheme}://, not libsql:// or d1://.`
    )
  }
  return transport
}

// WARN: Turso and D1 let a read-only transaction write, so every transport refuses a write before sending it.
const readingOnly =
  (run: RunStatements): RunStatements =>
  (texts, values, maxRows) =>
    texts.every((text) => readsOnly(text, SQLITE))
      ? run(texts, values, maxRows)
      : Promise.reject(
          new Error('A read-only transaction runs only statements that read.')
        )

const driver = <A>(call: () => A | PromiseLike<A>) =>
  driverCall(Dialect.SQLite, call)

const opened = (
  open: () => SqliteTransaction | PromiseLike<SqliteTransaction>
) =>
  Effect.acquireRelease(driver(open), (tx) =>
    Effect.orDie(driver(() => tx.release()))
  )

const toHandle = ({ commit, rollback, run, status }: SqliteTransaction) =>
  ({
    commit: driver(commit),
    execute: (sql, values, options) =>
      driver(() => runTimed(run, statementTexts(sql, values), values, options)),
    rollback: driver(rollback),
    ...(status && { status: driver(status) }),
  }) satisfies TxHandle

export const make = Effect.gen(function* makeSqlite() {
  const transactions = yield* Transactions

  return {
    ...transactions.queries(Dialect.SQLite),

    beginTransaction: ({ accessMode, connectionString, ownerId }) =>
      transactions
        .register(
          Effect.suspend(() => {
            const readOnly = accessMode === 'read only'
            const transport = getTransport(connectionString)
            return opened(() =>
              transport.transaction(connectionString, readOnly)
            ).pipe(
              Effect.map((tx) =>
                toHandle(readOnly ? { ...tx, run: readingOnly(tx.run) } : tx)
              )
            )
          }),
          ownerId
        )
        .pipe(Effect.map((txId) => ({ txId }))),

    cancel: () => Effect.void,

    execute: ({ connectionString, query: sql, values = [], ...options }) =>
      Effect.gen(function* execute() {
        const transport = getTransport(connectionString)
        const texts = statementTexts(sql, values)
        if (!transport.openSession) {
          const block = unwrapTransaction(sql, SQLITE)
          if (block) {
            return yield* Effect.scoped(
              Effect.gen(function* runBlock() {
                const tx = yield* opened(() =>
                  transport.transaction(connectionString, false)
                )
                const answer = yield* driver(() =>
                  runTimed(tx.run, block.statements, [], options)
                )
                yield* driver(() =>
                  block.commit ? tx.commit() : tx.rollback()
                )
                return answer
              })
            )
          }
          // WARN: A lone BEGIN or COMMIT would act on a connection the next statement never sees.
          if (
            texts.some(
              (text) =>
                leavesTransactionOpen(text, SQLITE) ||
                endsTransaction(text, SQLITE)
            )
          ) {
            return yield* Effect.fail(
              driverFailure(
                Dialect.SQLite,
                new Error(
                  'This database keeps no transaction open between requests, so run BEGIN through COMMIT as one whole script.'
                )
              )
            )
          }
        }
        return yield* driver(() =>
          runTimed(
            (...args) => transport.run(connectionString, ...args),
            texts,
            values,
            options
          )
        )
      }),

    openSession: ({ connectionString, ownerId }) =>
      transactions
        .register(
          Effect.suspend(() => {
            const { openSession } = getTransport(connectionString)
            if (!openSession) {
              return Effect.fail(
                driverFailure(
                  Dialect.SQLite,
                  new Error(
                    'this database keeps no transaction open between requests'
                  )
                )
              )
            }
            return opened(() => openSession(connectionString)).pipe(
              Effect.map(toHandle)
            )
          }),
          ownerId
        )
        .pipe(Effect.map((txId) => ({ txId }))),
  } satisfies Executor
})
