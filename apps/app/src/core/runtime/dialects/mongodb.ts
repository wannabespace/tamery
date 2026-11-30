import type { ResultSet } from '@tamery/connection/queries'
import { rowObjects } from '@tamery/connection/queries'
import { describeConnectionString } from '@tamery/connection/utils'
import { toShell } from '@tamery/mongo/shell'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { toError } from '@tamery/shared/utils'
import { Effect } from 'effect'
import type { TransactionSettings } from 'kysely'
import { memoize } from 'memoza'

import { runtime } from '~/lib/runtime'

import { createStatementRunner } from './driver'
import type { DialectOptions } from './transport'

export type MongoDocument = Record<string, unknown>

export interface MongoFindOptions {
  limit?: number
  projection?: MongoDocument
  skip?: number
  sort?: Record<string, 1 | -1>
}

const call = (method: string, ...args: unknown[]) => {
  const passed = args.slice(
    0,
    args.findLastIndex((arg) => arg !== undefined) + 1
  )
  return `${method}(${passed.map(toShell).join(', ')})`
}

type Execute = (text: string) => Promise<ResultSet[]>

const reader = (execute: Execute) => ({
  affected: async (text: string) => {
    const [set] = await execute(text)
    return set?.affectedRows ?? 0
  },
  documents: async <T>(text: string) => rowObjects(await execute(text)) as T[],
  value: async <T>(text: string, column: string) => {
    const [row] = rowObjects(await execute(text))
    return row?.[column] as T
  },
})

const mongoCollection = (execute: Execute, name: string) => {
  const { affected, documents, value } = reader(execute)
  const on = (method: string, ...args: unknown[]) =>
    `db.getCollection(${toShell(name)}).${call(method, ...args)}`
  return {
    aggregate: <T = MongoDocument>(pipeline: MongoDocument[]) =>
      documents<T>(on('aggregate', pipeline)),
    countDocuments: (filter: MongoDocument = {}) =>
      value<number>(on('countDocuments', filter), 'count'),
    createIndex: (keys: MongoDocument, options: MongoDocument = {}) =>
      execute(on('createIndex', keys, options)),
    dropIndex: (indexName: string) => affected(on('dropIndex', indexName)),
    deleteMany: (filter: MongoDocument) => affected(on('deleteMany', filter)),
    drop: () => execute(on('drop')),
    estimatedDocumentCount: () =>
      value<number>(on('estimatedDocumentCount'), 'count'),
    find: <T = MongoDocument>(
      filter: MongoDocument = {},
      { limit, projection, skip, sort }: MongoFindOptions = {}
    ) =>
      documents<T>(
        [
          on('find', filter, projection),
          sort && call('sort', sort),
          skip && call('skip', skip),
          limit && call('limit', limit),
        ]
          .filter(Boolean)
          .join('.')
      ),
    indexes: <T = MongoDocument>() => documents<T>(on('getIndexes')),
    insertMany: (rows: MongoDocument[]) => affected(on('insertMany', rows)),
    rename: (to: string) => execute(on('renameCollection', to)),
    updateOne: (filter: MongoDocument, update: MongoDocument) =>
      affected(on('updateOne', filter, update)),
  }
}

export type MongoCollection = ReturnType<typeof mongoCollection>

export interface MongoDatabase {
  adminCommand: <T = MongoDocument>(
    name: string,
    fields?: MongoDocument
  ) => Promise<T[]>
  collection: (name: string) => MongoCollection
  collections: () => Promise<{ name: string; type: string }[]>
  command: <T = MongoDocument>(
    name: string,
    fields?: MongoDocument
  ) => Promise<T[]>
  createCollection: (name: string) => Promise<ResultSet[]>
  createView: (
    name: string,
    source: string,
    pipeline: MongoDocument[]
  ) => Promise<ResultSet[]>
  name: string
  run: Execute
  /** WARN: A standalone server has no transactions, so the calls run one by one; `read only` still refuses writes. */
  transaction: (settings?: TransactionSettings & { commit?: boolean }) => {
    execute: <T>(scope: (tx: MongoDatabase) => Promise<T>) => Promise<T>
  }
}

const createMongoDatabase = (
  options: DialectOptions,
  txId: string | null
): MongoDatabase => {
  const { provider, run } = createStatementRunner(Dialect.MongoDB, options)

  const execute: Execute = async (text) => {
    try {
      // WARN: Builders call this with promises, so each statement runs on the app runtime; `signal` is the run's own (`createQuery`), and aborting it interrupts the statement.
      const { result } = await runtime.runPromise(
        run(
          { query: text, queryId: crypto.randomUUID(), values: [] },
          txId ?? options.txId ?? null
        ),
        { signal: options.signal }
      )
      return result
    } catch (error) {
      const wrapped = toError(error)
      wrapped.cause ??= `Failed statement:\n${text}`
      throw wrapped
    }
  }

  const { documents } = reader(execute)

  return {
    adminCommand: (name, fields) =>
      documents(`db.${call('adminCommand', { [name]: 1, ...fields })}`),
    collection: (name) => mongoCollection(execute, name),
    // WARN: Filtered here, not by a `$not` regex, which strict servers (DocumentDB, FerretDB) refuse.
    collections: async () => {
      const infos = await documents<{ name: string; type: string }>(
        `db.${call('getCollectionInfos', {}, { authorizedCollections: true, nameOnly: true })}`
      )
      return infos.filter(({ name }) => !name.startsWith('system.'))
    },
    command: (name, fields) =>
      documents(`db.${call('runCommand', { [name]: 1, ...fields })}`),
    createCollection: (name) => execute(`db.${call('createCollection', name)}`),
    createView: (name, source, pipeline) =>
      execute(`db.${call('createView', name, source, pipeline)}`),
    name:
      describeConnectionString(options.connectionString).defaultResourceName ??
      '',
    run: execute,
    transaction: ({ commit = true, ...settings } = {}) => ({
      execute: (scope) =>
        runtime.runPromise(
          Effect.gen(function* runMongoTransaction() {
            const { txId: transactionId } =
              yield* provider.beginTransaction(settings)
            const end = { txId: transactionId }
            return yield* Effect.tryPromise({
              catch: toError,
              try: () => scope(createMongoDatabase(options, transactionId)),
            }).pipe(
              Effect.tap(() =>
                commit
                  ? provider.commitTransaction(end)
                  : provider.rollbackTransaction(end)
              ),
              Effect.tapError(() => provider.rollbackTransaction(end))
            )
          })
        ),
    }),
  }
}

export const mongodbDialect = memoize(
  (options: DialectOptions) => createMongoDatabase(options, null),
  { cacheKey: ({ log: _log, ...rest }) => rest }
)
