import * as SQLite from '@journeyapps/wa-sqlite'
import SQLiteESMFactory from '@journeyapps/wa-sqlite/dist/wa-sqlite.mjs'
import type { AppUIMessage } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import { MCP_MAX_ROWS } from '@tamery/shared/ai/mcp'
import { toToolOutput } from '@tamery/shared/ai/tool-output'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { jsonText } from '@tamery/shared/format/value-text'
import { toError } from '@tamery/shared/utils'
import { quoteIdentifier } from '@tamery/sql/identifier'
import { Effect } from 'effect'

import { uniqueColumns } from '~/core/table/result-grid'

import { findChatResult } from './chat-results'

let loading: Promise<SQLiteAPI> | null = null

const TIME_LIMIT = 5000

type SQLiteAPI = ReturnType<typeof SQLite.Factory>

const loadSqlite = Effect.tryPromise({
  catch: toError,
  try: () => {
    loading ??= SQLiteESMFactory().then((module) => SQLite.Factory(module))
    return loading
  },
}).pipe(
  Effect.onError(() =>
    Effect.sync(() => {
      loading = null
    })
  )
)

const toSqliteValue = (value: unknown) => {
  if (typeof value === 'boolean') {
    return Number(value)
  }
  if (
    value === null ||
    typeof value === 'number' ||
    typeof value === 'string'
  ) {
    return value
  }
  return jsonText(value)
}

const fill = async (
  sqlite3: SQLiteAPI,
  db: number,
  messages: AppUIMessage[],
  inputs: ChatTools['combine']['input']['inputs']
) => {
  for (const { name, toolCallId } of inputs) {
    const set = findChatResult(messages, toolCallId)
    const columns = uniqueColumns(set.columns)
    // oxlint-disable-next-line no-await-in-loop -- one table after another on one connection
    await sqlite3.exec(
      db,
      `CREATE TABLE ${quoteIdentifier(name, Dialect.SQLite)} (${columns.map((column) => quoteIdentifier(column, Dialect.SQLite)).join(', ')})`
    )
    // oxlint-disable-next-line no-await-in-loop -- one table after another on one connection
    for await (const insert of sqlite3.statements(
      db,
      `INSERT INTO ${quoteIdentifier(name, Dialect.SQLite)} VALUES (${columns.map(() => '?').join(', ')})`
    )) {
      for (const row of set.rows) {
        sqlite3.bind_collection(insert, row.map(toSqliteValue))
        // oxlint-disable-next-line no-await-in-loop -- one row at a time on one statement
        await sqlite3.step(insert)
        // oxlint-disable-next-line no-await-in-loop -- one row at a time on one statement
        await sqlite3.reset(insert)
      }
    }
  }
}

const read = async (sqlite3: SQLiteAPI, db: number, statement: string) => {
  let rows: unknown[][] = []
  let columns: string[] = []
  for await (const prepared of sqlite3.statements(db, statement)) {
    const found: unknown[][] = []
    while (
      found.length <= MCP_MAX_ROWS &&
      // oxlint-disable-next-line no-await-in-loop -- one row at a time, so a huge result stops at the cap
      (await sqlite3.step(prepared)) === SQLite.SQLITE_ROW
    ) {
      found.push(sqlite3.row(prepared))
    }
    if (sqlite3.column_count(prepared) > 0) {
      columns = sqlite3.column_names(prepared)
      rows = found
    }
  }
  return toToolOutput([
    {
      affectedRows: null,
      columns,
      rows: rows.slice(0, MCP_MAX_ROWS),
      truncated: rows.length > MCP_MAX_ROWS,
    },
  ])
}

export const combineResults = Effect.fn(function* combineResults(
  messages: AppUIMessage[],
  { inputs, statement }: ChatTools['combine']['input']
) {
  const sqlite3 = yield* loadSqlite
  return yield* Effect.acquireUseRelease(
    Effect.promise(() => sqlite3.open_v2(':memory:')),
    (db) => {
      const deadline = Date.now() + TIME_LIMIT
      let timedOut = false
      // WARN(engine): The synchronous build never yields, so only SQLite's own progress check can stop a runaway statement.
      sqlite3.progress_handler(
        db,
        1000,
        () => {
          timedOut = Date.now() > deadline
          return Number(timedOut)
        },
        null
      )
      return Effect.tryPromise({
        catch: (error) =>
          timedOut
            ? new Error(
                `Combining ran longer than ${TIME_LIMIT / 1000} seconds. Combine fewer rows or simplify the statement.`,
                { cause: error }
              )
            : toError(error),
        try: async () => {
          await fill(sqlite3, db, messages, inputs)
          return read(sqlite3, db, statement)
        },
      })
    },
    (db) => Effect.promise(() => sqlite3.close(db))
  )
})
