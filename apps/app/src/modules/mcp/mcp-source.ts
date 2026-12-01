import type { ConnectionType } from '@tamery/shared/enums/connection-type'
import type { McpAccess, McpSource, McpTarget } from '@tamery/shared/mcp'
import { safeStorage } from '@tamery/shared/safe-storage'
import { Effect, Exit } from 'effect'

import { agentDatabase } from '~/core/agent/database'
import {
  OWN_DATABASE,
  resolveResource,
  resolveTarget,
} from '~/core/agent/target'
import type { ResultSet } from '~/core/queries/connection/custom'
import { notifications } from '~/lib/notifications'
import { posthog } from '~/lib/posthog'
import { runtime } from '~/lib/runtime'

import { approval } from './approval'
import { assertQuota, recordQuery } from './usage'

const getAbortSignal = (onAbort: (listener: () => void) => void) => {
  const controller = new AbortController()
  onAbort(() => controller.abort())
  return controller.signal
}

const toAgentTarget = <T extends McpTarget>({ resource, ...args }: T) => ({
  ...args,
  resource: resource ?? OWN_DATABASE,
})

const runForAgent = <E, R>(
  run: Effect.Effect<ResultSet[], E, R>,
  event: { access: McpAccess; connection_type: ConnectionType }
) =>
  run.pipe(
    Effect.onExit((exit) =>
      Effect.sync(() =>
        posthog.capture('mcp_query_run', {
          ...event,
          success: Exit.isSuccess(exit),
        })
      )
    ),
    Effect.tap(() =>
      Effect.sync(() => {
        void recordQuery()
      })
    )
  )

export const mcpSource: McpSource = {
  columnValues: (mcpArgs) => {
    const args = toAgentTarget(mcpArgs)
    posthog.capture('mcp_column_values_read', {
      connection_type: resolveResource(args).connection.type,
    })
    return runtime.runPromise(agentDatabase.columnValues(args))
  },
  connections: () => agentDatabase.connections('all'),
  describeTable: (mcpArgs) => {
    const args = toAgentTarget(mcpArgs)
    posthog.capture('mcp_table_described', {
      connection_type: resolveResource(args).connection.type,
    })
    return runtime.runPromise(agentDatabase.describeTable(args))
  },
  explain: (mcpArgs) => {
    const args = toAgentTarget(mcpArgs)
    posthog.capture('mcp_plan_explained', {
      analyze: args.analyze,
      connection_type: resolveTarget(args).connection.type,
    })
    return runtime.runPromise(agentDatabase.explain(args))
  },
  execute: async ({ approve, ...mcpStatement }, onAbort) => {
    const statement = toAgentTarget(mcpStatement)
    // WARN: Access `write` runs without asking, and safe storage values need the user's Run each time, so only Tamery's chat uses them.
    if (safeStorage.names(statement.statement).length > 0) {
      throw new Error('Safe storage entries are used only by the Tamery chat.')
    }
    const { connection, estimate, kind, resource, run } =
      await runtime.runPromise(agentDatabase.prepareWrite(statement))
    await assertQuota()
    const signal = getAbortSignal(onAbort)
    if (approve) {
      await approval.request({
        connection,
        estimate,
        kind,
        resourceName: resource?.name ?? null,
        signal,
        sql: statement.statement,
      })
    }
    const sets = await runtime.runPromise(
      runForAgent(run, {
        access: approve ? 'ask' : 'write',
        connection_type: connection.type,
      }),
      { signal }
    )
    if (!approve) {
      notifications.notify({
        body: statement.statement,
        title: `An agent changed ${connection.name}`,
      })
    }
    return sets
  },
  query: async (statement, onAbort) => {
    const { connection, run } = await runtime.runPromise(
      agentDatabase.prepareRead(toAgentTarget(statement))
    )
    await assertQuota()
    return runtime.runPromise(
      runForAgent(run, { access: 'read', connection_type: connection.type }),
      { signal: getAbortSignal(onAbort) }
    )
  },
  searchSavedQueries: (mcpArgs) => {
    const args = toAgentTarget(mcpArgs)
    posthog.capture('mcp_saved_queries_searched', {
      connection_type: resolveResource(args).connection.type,
    })
    return agentDatabase.searchSavedQueries(args)
  },
  searchSchema: (mcpArgs) => {
    const args = toAgentTarget(mcpArgs)
    posthog.capture('mcp_schema_searched', {
      connection_type: resolveResource(args).connection.type,
    })
    return runtime.runPromise(agentDatabase.searchSchema(args))
  },
  tables: async (args) => {
    const { connection, schemas } = await runtime.runPromise(
      agentDatabase.tables(toAgentTarget(args))
    )
    posthog.capture('mcp_tables_listed', {
      connection_type: connection.type,
      filtered: !!args.schema,
    })
    return { schemas }
  },
}
