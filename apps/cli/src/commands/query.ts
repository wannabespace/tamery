import process from 'node:process'

import { createORPCErrorConstructorMap } from '@orpc/contract'
import { ORPCError } from '@orpc/server'
import { Executors } from '@tamery/connection/dialects'
import { confineDuckdbFiles } from '@tamery/connection/dialects/duckdb/instances'
import { confineSqliteFiles } from '@tamery/connection/dialects/sqlite/client'
import type { ResultSet } from '@tamery/connection/queries'
import { NO_ROW_COUNT } from '@tamery/connection/queries'
import { Executor } from '@tamery/connection/queries/executor'
import { readsOnly as mongoReadsOnly } from '@tamery/mongo/effects'
import type { Dialect } from '@tamery/shared/enums/connection-type'
import { getDialect, isSqlDialect } from '@tamery/shared/enums/connection-type'
import { dialects, readsOnly as sqlReadsOnly } from '@tamery/sql'
import { Effect, Exit, Result } from 'effect'

import { Analytics } from '../analytics'
import { Api } from '../api'
import { NeedsTerminal, NotAllowed, queryFailed, UsageError } from '../errors'
import { Connections } from '../machine/connections'
import type { QueryErrors } from '../machine/errors'
import { queryErrors } from '../machine/errors'
import { printable } from '../machine/printable'
import { enableSshTunnels } from '../machine/ssh'
import { askInTerminal } from '../machine/terminal-question'
import { paint } from '../paint'
import { getAccount } from '../sign-in'
import { findConnection, readConnectionString } from './connection'

export const FORMATS = ['table', 'json', 'csv'] as const

const MAX_CELL_WIDTH = 60

const errors: QueryErrors = createORPCErrorConstructorMap(queryErrors)

const bigintAsText = (_key: string, item: unknown) =>
  typeof item === 'bigint' ? item.toString() : item

const getServerConnectionString = Effect.fn(function* getServerConnectionString(
  id: string
) {
  const api = yield* Api
  const server = yield* api.rpc.connections.resolve({ id })
  if (server.status !== 'modified') {
    return yield* Effect.fail(errors.NOT_FOUND())
  }
  return server.connectionString
})

const askToAllow = (name: string) => (access: string[]) =>
  askInTerminal(
    `Allow ${paint.bold(name)} to use ${access.map((item) => paint.bold(printable(item))).join(', ')} on this computer?`
  ).pipe(Effect.map((allowed) => allowed === true))

const resolveConnectionString = Effect.fn(function* resolveConnectionString(
  { id, name }: { id: string; name: string },
  dialect: Dialect,
  resourceName: string | undefined
) {
  const connections = yield* Connections
  const needed = {
    NEEDS_SECRETS: {
      ask: readConnectionString(`Connection string of ${name}`),
      unattended: `This computer does not have the secrets of ${paint.bold(name)} yet. Run the query once in a terminal to enter them.`,
    },
    UNCONFIRMED: {
      ask: getServerConnectionString(id),
      unattended: `${paint.bold(name)} opens a file or signs in with credentials from this computer. Run the query once in a terminal to allow it.`,
    },
  }
  for (;;) {
    const resolved = yield* Effect.result(
      connections.resolve(
        { connectionId: id, resourceName: resourceName ?? null },
        dialect,
        errors
      )
    )
    if (Result.isSuccess(resolved)) {
      return resolved.success
    }
    const { failure } = resolved
    const code = failure instanceof ORPCError ? failure.code : null
    if (code !== 'NEEDS_SECRETS' && code !== 'UNCONFIRMED') {
      return yield* Effect.fail(failure)
    }
    if (!process.stdin.isTTY) {
      return yield* new NeedsTerminal({ message: needed[code].unattended })
    }
    const connectionString = yield* needed[code].ask
    const allowed = yield* connections.save(
      { connectionId: id, connectionString },
      askToAllow(name),
      errors
    )
    if (!allowed) {
      return yield* new NotAllowed({
        message: `Did not allow ${paint.bold(name)}.`,
      })
    }
  }
})

const run = Effect.fn(function* run({
  connectionString,
  dialect,
  maxRows,
  sql,
  write,
}: {
  connectionString: string
  dialect: Dialect
  maxRows: number
  sql: string
  write: boolean
}) {
  const executor = yield* Executor
  const readOnly =
    write ||
    (isSqlDialect(dialect)
      ? sqlReadsOnly(sql, dialects[dialect])
      : mongoReadsOnly(sql))
  if (!readOnly) {
    return yield* new UsageError({
      message: `Without ${paint.flag('--write')}, one read-only statement runs at a time, such as SELECT, SHOW, EXPLAIN, or a MongoDB find or aggregate.`,
    })
  }
  return yield* (
    write
      ? executor.execute({ connectionString, maxRows, query: sql })
      : Effect.acquireUseRelease(
          executor.beginTransaction({
            accessMode: 'read only',
            connectionString,
          }),
          ({ txId }) =>
            executor.executeTransaction({
              maxRows,
              query: sql,
              txId,
              values: [],
            }),
          ({ txId }) =>
            Effect.ignoreCause(executor.rollbackTransaction({ txId }))
        )
  ).pipe(Effect.mapError(queryFailed))
})

const toText = (value: unknown) => {
  if (value === null || value === undefined) {
    return ''
  }
  if (typeof value === 'object') {
    return JSON.stringify(value, bigintAsText)
  }
  return String(value)
}

const toCell = (value: unknown) => {
  const text = printable(toText(value).replaceAll(/\s+/gu, ' '))
  return text.length > MAX_CELL_WIDTH
    ? `${text.slice(0, MAX_CELL_WIDTH - 1)}…`
    : text
}

const countRows = (count: number) => `${count} ${count === 1 ? 'row' : 'rows'}`

const printTable = ({ affectedRows, columns, rows, truncated }: ResultSet) => {
  if (columns.length === 0) {
    console.log(
      paint.dim(
        affectedRows === NO_ROW_COUNT
          ? 'Done'
          : `${countRows(affectedRows)} changed`
      )
    )
    return
  }
  const headers = columns.map(toCell)
  const cells = rows.map((row) => row.map(toCell))
  const widths = headers.map((header, index) =>
    Math.max(header.length, ...cells.map((row) => row[index]?.length ?? 0))
  )
  const line = (values: string[]) =>
    values
      .map((value, index) => value.padEnd(widths[index] ?? 0))
      .join('  ')
      .trimEnd()
  console.log(paint.bold(line(headers)))
  for (const row of cells) {
    console.log(line(row))
  }
  console.log(
    paint.dim(
      truncated
        ? `First ${rows.length} rows. Pass --max-rows for more.`
        : countRows(rows.length)
    )
  )
}

const csvField = (value: unknown) => {
  const text = process.stdout.isTTY ? printable(toText(value)) : toText(value)
  return /[",\n\r]/u.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

const printCsv = ({ columns, rows, truncated }: ResultSet) => {
  for (const row of [columns, ...rows]) {
    console.log(row.map(csvField).join(','))
  }
  if (truncated) {
    process.stderr.write(
      `First ${rows.length} rows. Pass --max-rows for more.\n`
    )
  }
}

const readSql = Effect.fn(function* readSql(sql: string | undefined) {
  const given =
    sql ??
    (process.stdin.isTTY ? '' : yield* Effect.promise(() => Bun.stdin.text()))
  if (!given.trim()) {
    return yield* new UsageError({
      message:
        'Pass the statement after the connection, or pipe it in: tamery query <connection> < query.sql',
    })
  }
  return given.trim()
})

export const query = Effect.fn(function* query(options: {
  connection: string
  database: string | undefined
  format: (typeof FORMATS)[number]
  'max-rows': string
  sql: string | undefined
  write: boolean | undefined
}) {
  const maxRows = Number(options['max-rows'])
  if (!Number.isInteger(maxRows) || maxRows < 1) {
    return yield* new UsageError({
      message: '--max-rows must be a whole number above 0.',
    })
  }
  const sql = yield* readSql(options.sql)
  yield* getAccount(!!process.stdin.isTTY)
  const found = yield* findConnection(options.connection)
  const dialect = getDialect(found.type)
  yield* enableSshTunnels
  confineDuckdbFiles()
  confineSqliteFiles()
  const connectionString = yield* resolveConnectionString(
    found,
    dialect,
    options.database
  )
  const write = !!options.write
  const ran = yield* Effect.exit(
    run({ connectionString, dialect, maxRows, sql, write }).pipe(
      Effect.provide(Executors.get(dialect))
    )
  )
  const analytics = yield* Analytics
  yield* analytics.capture('query_run', {
    duration_ms: Exit.isSuccess(ran) ? Math.round(ran.value.duration) : null,
    format: options.format,
    rows: Exit.isSuccess(ran)
      ? ran.value.result.reduce((total, { rows }) => total + rows.length, 0)
      : 0,
    success: Exit.isSuccess(ran),
    type: dialect,
    write,
  })
  const { result } = yield* ran
  if (options.format === 'json') {
    console.log(JSON.stringify(result, bigintAsText, 2))
    return
  }
  for (const [index, set] of result.entries()) {
    if (index > 0) {
      console.log('')
    }
    if (options.format === 'csv') {
      printCsv(set)
    } else {
      printTable(set)
    }
  }
})
