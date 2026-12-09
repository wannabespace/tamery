import { ToolCallRefused } from '@tamery/chat/errors'
import { MCP_MAX_ROWS } from '@tamery/shared/ai/mcp'
import { safeStorage } from '@tamery/shared/ai/safe-storage'
import { toToolOutput } from '@tamery/shared/ai/tool-output'
import { getDialect, isSqlDialect } from '@tamery/shared/enums/connection-type'
import { dialects, splitStatements } from '@tamery/sql'
import { Effect, Exit } from 'effect'

import { getCollections } from '~/core/collections'
import { refreshAfterRun } from '~/core/connection/refresh-after-run'
import type { Connection, ConnectionResource } from '~/core/connection/sync'
import { estimateQuery } from '~/core/queries/connection/estimate'
import { explainQuery } from '~/core/queries/connection/explain'
import { statementQuery } from '~/core/queries/connection/statement'
import { transactionQuery } from '~/core/queries/connection/transaction'
import { resourceTablesAndSchemasQueryOptions } from '~/core/queries/tables/list'
import { getQueryLanguage } from '~/core/runtime/language'
import {
  connectionResourceToQueryParams,
  connectionToQueryParams,
} from '~/core/runtime/query'
import { workspaceSelection } from '~/core/workspace/utils'

import { columnValues } from './column-values'
import { describeTable } from './describe-table'
import { safeEntries } from './safe-entries'
import { safeRuns } from './safe-runs'
import { searchSavedQueries } from './saved-queries'
import { searchSchema } from './search-schema'
import type { AgentTarget } from './target'
import {
  fetchForAgent,
  getResources,
  resolveResource,
  resolveTarget,
} from './target'

type Statement = AgentTarget & { statement: string }

/** WARN(security): Classified from the statement text, never the agent's claim: approvals, policies and the audit log rely on it. */
export type OperationKind = 'destructive' | 'read' | 'write'

export type RowEstimate =
  | { kind: 'rows'; rows: number }
  | { kind: 'unavailable' }
  | { kind: 'failed' }

const ESTIMATE_BUDGET_MS = 3000

const EXPLAINED_COMMANDS = new Set([
  'DELETE',
  'INSERT',
  'MERGE',
  'REPLACE',
  'SELECT',
  'TABLE',
  'UPDATE',
  'VALUES',
  'WITH',
])

const getQueryParams = Effect.fn(function* getQueryParams(
  connection: Connection,
  resource: ConnectionResource | undefined
) {
  const params = yield* resource
    ? connectionResourceToQueryParams(resource)
    : connectionToQueryParams(connection)
  return { ...params, resultSets: { maxRows: MCP_MAX_ROWS } }
})

const checkWrite = Effect.fn(function* checkWrite(
  sql: string,
  connection: Connection
) {
  const dialect = getDialect(connection.type)
  const language = getQueryLanguage(dialect)
  if (language.split(sql).length !== 1) {
    return yield* Effect.fail(
      new ToolCallRefused({
        message:
          'Run one statement at a time, or wrap several in BEGIN … COMMIT to run them together (on Oracle, in one BEGIN … END; block; not on ClickHouse, which has no transactions).',
      })
    )
  }
  if (safeEntries.inText(sql, dialect)) {
    return yield* Effect.fail(
      new ToolCallRefused({
        message:
          "Write {{safe:Name}} as a whole value, never inside a quoted string or a comment. To put it into text, concatenate, such as 'Bearer ' || {{safe:Token}} or CONCAT('Bearer ', {{safe:Token}}).",
      })
    )
  }
  return { dialect, language }
})

export const agentDatabase = {
  columnValues,
  connections: (scope: 'active-workspace' | 'all') => {
    const { connectionsCollection, workspacesCollection } = getCollections()
    const workspace = workspaceSelection.current(workspacesCollection.toArray)
    return connectionsCollection.toArray
      .filter(
        (connection) =>
          scope === 'all' || connection.workspaceId === workspace?.id
      )
      .map(({ id, label, name, type }) => ({
        id,
        label,
        name,
        resources: getResources(id),
        type,
      }))
  },
  /** WARN(contract): Fails only on the statement's own faults: a connection that cannot open here keeps the change for Run in another window. */
  checkWrite: Effect.fn(function* checkWriteStatement({
    connectionId,
    statement,
  }: Statement) {
    const connection = getCollections().connectionsCollection.get(connectionId)
    if (connection) {
      yield* checkWrite(statement, connection)
    }
  }),
  describeTable,
  prepareRead: Effect.fn(function* prepareRead({
    statement: sql,
    ...target
  }: Statement) {
    const { connection, resource } = yield* resolveTarget(target)
    if (safeStorage.names(sql).length > 0) {
      return yield* Effect.fail(
        new ToolCallRefused({
          message:
            'A statement using a safe storage entry runs only through execute, which waits for the user to press Run.',
        })
      )
    }
    if (!getQueryLanguage(getDialect(connection.type)).readsOnly(sql)) {
      return yield* Effect.fail(
        new ToolCallRefused({
          message:
            'Only one read-only statement (SELECT, WITH, SHOW, DESCRIBE, EXPLAIN, or a MongoDB find, aggregate, count or distinct) runs at a time.',
        })
      )
    }
    const params = yield* getQueryParams(connection, resource)
    return {
      connection,
      kind: 'read' as OperationKind,
      run: transactionQuery({
        accessMode: 'read only',
        commit: false,
        statements: [sql],
      })
        .run(params)
        .pipe(Effect.map(toToolOutput)),
    }
  }),
  prepareWrite: Effect.fn(function* prepareWrite({
    statement: sql,
    ...target
  }: Statement) {
    const { connection, resource } = yield* resolveTarget(target)
    const { dialect, language } = yield* checkWrite(sql, connection)
    const params = yield* getQueryParams(connection, resource)
    const estimator =
      safeStorage.names(sql).length > 0 ? null : estimateQuery(sql, dialect)
    let kind: OperationKind = language.readsOnly(sql) ? 'read' : 'write'
    if (language.destructive(sql).length > 0) {
      kind = 'destructive'
    }
    const ran = { ...target, statement: sql }
    return {
      additive: language.additiveOnly(sql),
      connection,
      /** WARN(race): The pool holds one connection: settle this before `run`. */
      estimate: (estimator
        ? estimator.run(params).pipe(
            Effect.timeout(ESTIMATE_BUDGET_MS),
            Effect.exit,
            Effect.map((rows) => {
              if (Exit.isFailure(rows)) {
                return { kind: 'failed' }
              }
              return rows.value === null
                ? { kind: 'unavailable' }
                : { kind: 'rows', rows: rows.value }
            })
          )
        : Effect.succeed({
            kind: 'unavailable',
          })) as Effect.Effect<RowEstimate>,
      kind,
      resource,
      run: Effect.gen(function* run() {
        const entries = yield* safeEntries.fetch(sql)
        const hidden = safeEntries.hidden(dialect, entries)
        const sets = yield* statementQuery(
          safeEntries.fill(sql, dialect, entries),
          dialect
        )
          .run(safeEntries.withRedactedLog(params, hidden))
          .pipe(
            Effect.mapError((error) =>
              hidden.length > 0 ? safeRuns.failed(ran, error, hidden) : error
            )
          )
        if (resource) {
          refreshAfterRun(resource, dialect, sql)
        }
        const output = safeStorage.redact(toToolOutput(sets), hidden)
        return hidden.length > 0 ? safeRuns.withhold(ran, output) : output
      }),
    }
  }),
  searchSavedQueries,
  searchSchema,
  explain: Effect.fn(function* explain({
    analyze,
    statement: sql,
    ...target
  }: Statement & { analyze: boolean }) {
    const { connection, resource } = yield* resolveTarget(target)
    const dialect = getDialect(connection.type)
    const [statement, ...rest] = isSqlDialect(dialect)
      ? splitStatements(sql, dialects[dialect])
      : []
    if (
      !statement ||
      rest.length > 0 ||
      !EXPLAINED_COMMANDS.has(statement.tokens[0]?.text.toUpperCase() ?? '')
    ) {
      return yield* Effect.fail(
        new ToolCallRefused({
          message:
            'Explain one SQL statement that starts with SELECT, WITH, INSERT, UPDATE, DELETE or MERGE.',
        })
      )
    }
    if (analyze && !getQueryLanguage(dialect).readsOnly(sql)) {
      return yield* Effect.fail(
        new ToolCallRefused({
          message:
            'analyze runs the statement, so only a read takes it. Explain this one without analyze.',
        })
      )
    }
    const params = yield* getQueryParams(connection, resource)
    return toToolOutput(
      yield* explainQuery({ analyze, statement: sql }).run(params)
    )
  }),
  tables: Effect.fn(function* tables({
    schema,
    ...target
  }: AgentTarget & { schema?: string | null }) {
    const { connection, resource } = yield* resolveResource(target)
    const { schemas } = yield* fetchForAgent(
      resourceTablesAndSchemasQueryOptions({ connectionResource: resource })
    )
    if (!schema) {
      return { connection, schemas }
    }
    const match = schemas.filter(({ name }) => name === schema)
    if (match.length === 0) {
      return yield* Effect.fail(
        new ToolCallRefused({
          message: `No schema "${schema}". Call list_tables without schema for the schemas.`,
        })
      )
    }
    return { connection, schemas: match }
  }),
}
