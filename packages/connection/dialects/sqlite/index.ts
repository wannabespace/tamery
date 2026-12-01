import { Dialect, Provider } from '@tamery/shared/enums/connection-type'
import type { MaybePromise } from '@tamery/shared/utils'
import {
  endsTransaction,
  leavesTransactionOpen,
  readsOnly,
  unwrapTransaction,
} from '@tamery/sql'
import { Effect, Layer } from 'effect'

import { getProviderOfScheme } from '../../connection-parts'
import { toDriverError } from '../../errors/to-driver-error'
import { readConnectionString } from '../../parse-connection-string'
import { driverCall } from '../../queries/driver'
import { Executor } from '../../queries/executor'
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
    return Effect.succeed(fileTransport)
  }
  const provider = getProviderOfScheme(scheme)
  const transport = provider && SERVER_TRANSPORTS[provider]
  if (!transport) {
    return Effect.fail(
      toDriverError(
        Dialect.SQLite,
        new Error(
          `Tamery cannot tell which provider serves this SQLite server: its string starts with ${scheme}://, not libsql:// or d1://.`
        )
      )
    )
  }
  return Effect.succeed(transport)
}

// WARN(engine): Turso and D1 let a read-only transaction write, so every transport refuses a write before sending it.
const readingOnly =
  (run: RunStatements): RunStatements =>
  (texts, values, maxRows) =>
    texts.every((text) => readsOnly(text, SQLITE))
      ? run(texts, values, maxRows)
      : Promise.reject(
          new Error('A read-only transaction runs only statements that read.')
        )

const driver = <A>(call: () => MaybePromise<A>) =>
  driverCall(Dialect.SQLite, () => Promise.resolve(call()))

const opened = (open: () => MaybePromise<SqliteTransaction>) =>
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

const make = Effect.gen(function* makeSqlite() {
  const transactions = yield* Transactions

  return {
    ...transactions.queries(Dialect.SQLite),

    beginTransaction: ({ accessMode, connectionString, ownerId }) =>
      transactions
        .register(
          Effect.gen(function* begin() {
            const readOnly = accessMode === 'read only'
            const transport = yield* getTransport(connectionString)
            return yield* opened(() =>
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
        const transport = yield* getTransport(connectionString)
        const texts = statementTexts(sql, values)
        if (!transport.openSession) {
          const block = unwrapTransaction(sql, SQLITE)
          if (block) {
            // WARN(race): Uninterruptible: SQLite cannot cancel, and releasing the transaction under its running statements would roll back a script the client already sent whole.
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
            ).pipe(Effect.uninterruptible)
          }
          // WARN(engine): A lone BEGIN or COMMIT would act on a connection the next statement never sees.
          if (
            texts.some(
              (text) =>
                leavesTransactionOpen(text, SQLITE) ||
                endsTransaction(text, SQLITE)
            )
          ) {
            return yield* Effect.fail(
              toDriverError(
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
          Effect.gen(function* open() {
            const { openSession } = yield* getTransport(connectionString)
            if (!openSession) {
              return yield* Effect.fail(
                toDriverError(
                  Dialect.SQLite,
                  new Error(
                    'this database keeps no transaction open between requests'
                  )
                )
              )
            }
            return toHandle(yield* opened(() => openSession(connectionString)))
          }),
          ownerId
        )
        .pipe(Effect.map((txId) => ({ txId }))),
  } satisfies typeof Executor.Service
})

export const layer = Layer.effect(Executor, make)
