import * as SQLite from '@journeyapps/wa-sqlite'
import SQLiteESMFactory from '@journeyapps/wa-sqlite/dist/wa-sqlite.mjs'
import type { AppUIMessage } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { MCP_MAX_ROWS } from '@tamery/shared/mcp'
import { toToolOutput } from '@tamery/shared/tool-output'
import { quoteIdentifier } from '@tamery/sql/identifier'

import { uniqueColumns } from '~/core/table/result-grid'

import { findChatResult } from './chat-results'

let loading: Promise<SQLiteAPI> | null = null

const TIME_LIMIT = 5000

const loadSqlite = async () => {
  loading ??= SQLiteESMFactory().then((module) => SQLite.Factory(module))
  try {
    return await loading
  } catch (error) {
    loading = null
    throw error
  }
}

type SQLiteAPI = ReturnType<typeof SQLite.Factory>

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
  return JSON.stringify(value)
}

export const combineResults = async (
  messages: AppUIMessage[],
  { inputs, statement }: ChatTools['combine']['input']
) => {
  const sqlite3 = await loadSqlite()
  const db = await sqlite3.open_v2(':memory:')
  try {
    for (const { name, toolCallId } of inputs) {
      const set = findChatResult(messages, toolCallId)
      const columns = uniqueColumns(set.columns)
      // oxlint-disable-next-line no-await-in-loop
      await sqlite3.exec(
        db,
        `CREATE TABLE ${quoteIdentifier(name, Dialect.SQLite)} (${columns.map((column) => quoteIdentifier(column, Dialect.SQLite)).join(', ')})`
      )
      // oxlint-disable-next-line no-await-in-loop
      for await (const insert of sqlite3.statements(
        db,
        `INSERT INTO ${quoteIdentifier(name, Dialect.SQLite)} VALUES (${columns.map(() => '?').join(', ')})`
      )) {
        for (const row of set.rows) {
          sqlite3.bind_collection(insert, row.map(toSqliteValue))
          // oxlint-disable-next-line no-await-in-loop
          await sqlite3.step(insert)
          // oxlint-disable-next-line no-await-in-loop
          await sqlite3.reset(insert)
        }
      }
    }
    const deadline = Date.now() + TIME_LIMIT
    // WARN(engine): The synchronous build never yields, so only SQLite's own progress check can stop a runaway statement.
    sqlite3.progress_handler(
      db,
      1000,
      () => Number(Date.now() > deadline),
      null
    )
    let rows: unknown[][] = []
    let columns: string[] = []
    try {
      for await (const prepared of sqlite3.statements(db, statement)) {
        const read: unknown[][] = []
        while (
          read.length <= MCP_MAX_ROWS &&
          // oxlint-disable-next-line no-await-in-loop -- one row at a time, so a huge result stops at the cap
          (await sqlite3.step(prepared)) === SQLite.SQLITE_ROW
        ) {
          read.push(sqlite3.row(prepared))
        }
        if (sqlite3.column_count(prepared) > 0) {
          columns = sqlite3.column_names(prepared)
          rows = read
        }
      }
    } catch (error) {
      if (Date.now() > deadline) {
        throw new Error(
          `The statement ran longer than ${TIME_LIMIT / 1000} seconds. Combine fewer rows or simplify it.`,
          { cause: error }
        )
      }
      throw error
    }
    return toToolOutput([
      {
        affectedRows: null,
        columns,
        rows: rows.slice(0, MCP_MAX_ROWS),
        truncated: rows.length > MCP_MAX_ROWS,
      },
    ])
  } finally {
    await sqlite3.close(db)
  }
}
