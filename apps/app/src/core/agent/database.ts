import { getDialect, isSqlDialect } from '@tamery/shared/enums/connection-type'
import { MCP_MAX_ROWS } from '@tamery/shared/mcp'
import { safeStorage } from '@tamery/shared/safe-storage'
import { toToolOutput } from '@tamery/shared/tool-output'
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
import { runtime } from '~/lib/runtime'

import { columnValues } from './column-values'
import { describeTable } from './describe-table'
import { safeEntries } from './safe-entries'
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

/** WARN: Classified from the statement text, never the agent's claim: approvals, policies and the audit log rely on it. */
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
  describeTable,
  prepareRead: async ({ statement: sql, ...target }: Statement) => {
    const { connection, resource } = resolveTarget(target)
    if (safeStorage.names(sql).length > 0) {
      throw new Error(
        'A statement using a safe storage entry runs only through execute, which waits for the user to press Run.'
      )
    }
    if (!getQueryLanguage(getDialect(connection.type)).readsOnly(sql)) {
      throw new Error(
        'Only one read-only statement (SELECT, WITH, SHOW, DESCRIBE, EXPLAIN, or a MongoDB find, aggregate, count or distinct) runs at a time.'
      )
    }
    const params = await runtime.runPromise(
      getQueryParams(connection, resource)
    )
    return {
      connection,
      kind: 'read' as OperationKind,
      run: async (signal: AbortSignal) =>
        toToolOutput(
          await runtime.runPromise(
            transactionQuery({
              accessMode: 'read only',
              commit: false,
              statements: [sql],
            }).run(params),
            { signal }
          )
        ),
    }
  },
  prepareWrite: async ({ statement: sql, ...target }: Statement) => {
    const { connection, resource } = resolveTarget(target)
    const dialect = getDialect(connection.type)
    const language = getQueryLanguage(dialect)
    if (language.split(sql).length !== 1) {
      throw new Error(
        'Run one statement at a time, or wrap several in BEGIN … COMMIT to run them together (on Oracle, in one BEGIN … END; block; not on ClickHouse, which has no transactions).'
      )
    }
    if (safeEntries.inText(sql, dialect)) {
      throw new Error(
        "Write {{safe:Name}} as a whole value, never inside a quoted string or a comment. To put it into text, concatenate, such as 'Bearer ' || {{safe:Token}} or CONCAT('Bearer ', {{safe:Token}})."
      )
    }
    const params = await runtime.runPromise(
      getQueryParams(connection, resource)
    )
    const usesSafeEntries = safeStorage.names(sql).length > 0
    const estimator = usesSafeEntries ? null : estimateQuery(sql, dialect)
    let kind: OperationKind = language.readsOnly(sql) ? 'read' : 'write'
    if (language.destructive(sql).length > 0) {
      kind = 'destructive'
    }
    return {
      additive: language.additiveOnly(sql),
      connection,
      /** WARN: The pool holds one connection: settle this before `run`. */
      estimate: async (signal: AbortSignal): Promise<RowEstimate> => {
        if (!estimator) {
          return { kind: 'unavailable' }
        }
        const rows = await runtime.runPromiseExit(estimator.run(params), {
          signal: AbortSignal.any([
            signal,
            AbortSignal.timeout(ESTIMATE_BUDGET_MS),
          ]),
        })
        if (Exit.isFailure(rows)) {
          return { kind: 'failed' }
        }
        return rows.value === null
          ? { kind: 'unavailable' }
          : { kind: 'rows', rows: rows.value }
      },
      kind,
      resource,
      run: async (signal: AbortSignal) => {
        const entries = await safeEntries.fetch(sql)
        const hidden = safeEntries.hidden(dialect, entries)
        const sets = await runtime.runPromise(
          statementQuery(safeEntries.fill(sql, dialect, entries), dialect)
            .run(safeEntries.withRedactedLog(params, hidden))
            .pipe(
              Effect.mapError((error) =>
                hidden.length > 0
                  ? safeEntries.failed(
                      { ...target, statement: sql },
                      error,
                      hidden
                    )
                  : error
              )
            ),
          { signal }
        )
        if (resource) {
          refreshAfterRun(resource, dialect, sql)
        }
        const output = safeStorage.redact(toToolOutput(sets), hidden)
        return hidden.length > 0
          ? safeEntries.withhold({ ...target, statement: sql }, output)
          : output
      },
      usesSafeEntries,
    }
  },
  searchSavedQueries,
  searchSchema,
  explain: async ({
    analyze,
    statement: sql,
    ...target
  }: Statement & { analyze: boolean }) => {
    const { connection, resource } = resolveTarget(target)
    const dialect = getDialect(connection.type)
    const [statement, ...rest] = isSqlDialect(dialect)
      ? splitStatements(sql, dialects[dialect])
      : []
    if (
      !statement ||
      rest.length > 0 ||
      !EXPLAINED_COMMANDS.has(statement.tokens[0]?.text.toUpperCase() ?? '')
    ) {
      throw new Error(
        'Explain one SQL statement that starts with SELECT, WITH, INSERT, UPDATE, DELETE or MERGE.'
      )
    }
    if (analyze && !getQueryLanguage(dialect).readsOnly(sql)) {
      throw new Error(
        'analyze runs the statement, so only a read takes it. Explain this one without analyze.'
      )
    }
    return toToolOutput(
      await runtime.runPromise(
        Effect.andThen(
          getQueryParams(connection, resource),
          explainQuery({ analyze, statement: sql }).run
        )
      )
    )
  },
  tables: async ({
    schema,
    ...target
  }: AgentTarget & { schema?: string | null }) => {
    const { connection, resource } = resolveResource(target)
    const { schemas } = await fetchForAgent(
      resourceTablesAndSchemasQueryOptions({ connectionResource: resource })
    )
    if (!schema) {
      return { connection, schemas }
    }
    const match = schemas.filter(({ name }) => name === schema)
    if (match.length === 0) {
      throw new Error(
        `No schema "${schema}". Call list_tables without schema for the schemas.`
      )
    }
    return { connection, schemas: match }
  },
}
