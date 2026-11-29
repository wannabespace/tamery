import type { DatabaseSync } from 'node:sqlite'

import { openDatabase } from './client'
import type {
  RunStatements,
  SqliteTransaction,
  SqliteTransport,
  SqliteValue,
} from './run'
import { toOutput } from './run'

const runOn = (
  db: DatabaseSync,
  texts: string[],
  values: SqliteValue[],
  maxRows: number
): Awaited<ReturnType<RunStatements>> =>
  texts.map((text) => {
    const statement = db.prepare(text)
    // oxlint-disable-next-line tamery/no-comments
    // Not the constructor's readBigInts/returnArrays: Node 22.16, the CLI's floor, ignores them.
    statement.setReadBigInts(true)
    statement.setReturnArrays(true)
    const columns = statement.columns().map((column) => column.name)
    if (columns.length === 0) {
      return {
        affectedRows: Number(statement.run(...values).changes),
        columns,
        rows: [],
      }
    }
    const rows = statement
      .iterate(...values)
      .take(maxRows + 1)
      .map((row) => Object.values(row).map(toOutput))
      .toArray()
    return { affectedRows: null, columns, rows }
  })

const sessionOn = (db: DatabaseSync): SqliteTransaction => ({
  commit: () => db.exec('COMMIT'),
  release: () => db.close(),
  rollback: () => db.exec('ROLLBACK'),
  run: (texts, values, maxRows) =>
    Promise.resolve(runOn(db, texts, values, maxRows)),
  status: () => Promise.resolve(db.isTransaction ? 'open' : 'ended'),
})

export const fileTransport = {
  openSession: (connectionString) => sessionOn(openDatabase(connectionString)),

  // oxlint-disable-next-line tamery/no-comments
  // A handle per call: a cached one keeps reading a file another tool deleted and recreated.
  run: (connectionString, texts, values, maxRows) => {
    using db = openDatabase(connectionString)
    return Promise.resolve(runOn(db, texts, values, maxRows))
  },

  transaction: (connectionString, readOnly) => {
    const db = openDatabase(connectionString)
    if (readOnly) {
      db.exec('PRAGMA query_only = ON')
    }
    db.exec('BEGIN')
    return Promise.resolve(sessionOn(db))
  },
} satisfies SqliteTransport
