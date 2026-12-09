import type { McpAccess, McpSource, McpTarget } from '@tamery/shared/ai/mcp'
import { safeStorage } from '@tamery/shared/ai/safe-storage'
import type { ConnectionType } from '@tamery/shared/enums/connection-type'
import { Clock, Effect, Exit } from 'effect'

import { agentDatabase } from '~/core/agent/database'
import { ToolCallRefused } from '~/core/agent/errors'
import {
  OWN_DATABASE,
  resolveResource,
  resolveTarget,
} from '~/core/agent/target'
import { posthog } from '~/core/analytics/posthog'
import type { Connection } from '~/core/connection/sync'
import { notifications } from '~/core/notifications'
import type { ResultSet } from '~/core/queries/connection/custom'
import { untilAborted } from '~/core/runtime/abort'
import { runtime } from '~/core/runtime/runtime'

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

const captureTarget = (
  event: string,
  resolved: Effect.Effect<{ connection: Connection }, ToolCallRefused>,
  properties: Record<string, unknown> = {}
) =>
  Effect.andThen(resolved, ({ connection }) =>
    Effect.sync(() =>
      posthog.capture(event, {
        ...properties,
        connection_type: connection.type,
      })
    )
  )

export const mcpSource: McpSource = {
  columnValues: (mcpArgs) => {
    const args = toAgentTarget(mcpArgs)
    return runtime.runPromise(
      Effect.andThen(
        captureTarget('mcp_column_values_read', resolveResource(args)),
        agentDatabase.columnValues(args)
      )
    )
  },
  connections: () => agentDatabase.connections('all'),
  describeTable: (mcpArgs) => {
    const args = toAgentTarget(mcpArgs)
    return runtime.runPromise(
      Effect.andThen(
        captureTarget('mcp_table_described', resolveResource(args)),
        agentDatabase.describeTable(args)
      )
    )
  },
  explain: (mcpArgs) => {
    const args = toAgentTarget(mcpArgs)
    return runtime.runPromise(
      Effect.andThen(
        captureTarget('mcp_plan_explained', resolveTarget(args), {
          analyze: args.analyze,
        }),
        agentDatabase.explain(args)
      )
    )
  },
  execute: ({ approve, ...mcpStatement }, onAbort) =>
    runtime.runPromise(
      Effect.gen(function* execute() {
        const statement = toAgentTarget(mcpStatement)
        // WARN(security): Access `write` runs without asking, and safe storage values need the user's Run each time, so only Tamery's chat uses them.
        if (safeStorage.names(statement.statement).length > 0) {
          return yield* Effect.fail(
            new ToolCallRefused({
              message: 'Safe storage entries are used only by the Tamery chat.',
            })
          )
        }
        const { connection, estimate, kind, resource, run } =
          yield* agentDatabase.prepareWrite(statement)
        yield* Effect.promise(assertQuota)
        const signal = getAbortSignal(onAbort)
        if (approve) {
          yield* approval.request({
            connection,
            estimate,
            kind,
            resourceName: resource?.name ?? null,
            signal,
            sql: statement.statement,
          })
        }
        const startedAt = yield* Clock.currentTimeMillis
        const sets = yield* runForAgent(run, {
          access: approve ? 'ask' : 'write',
          connection_type: connection.type,
        }).pipe(Effect.raceFirst(untilAborted(signal)))
        const endedAt = yield* Clock.currentTimeMillis
        if (!approve) {
          notifications.notify({
            body: statement.statement,
            title: `An agent changed ${connection.name}`,
          })
        }
        return { durationMs: endedAt - startedAt, output: sets }
      })
    ),
  query: (statement, onAbort) =>
    runtime.runPromise(
      Effect.gen(function* query() {
        const { connection, run } = yield* agentDatabase.prepareRead(
          toAgentTarget(statement)
        )
        yield* Effect.promise(assertQuota)
        return yield* runForAgent(run, {
          access: 'read',
          connection_type: connection.type,
        }).pipe(Effect.raceFirst(untilAborted(getAbortSignal(onAbort))))
      })
    ),
  searchSavedQueries: (mcpArgs) => {
    const args = toAgentTarget(mcpArgs)
    return runtime.runPromise(
      Effect.andThen(
        captureTarget('mcp_saved_queries_searched', resolveResource(args)),
        agentDatabase.searchSavedQueries(args)
      )
    )
  },
  searchSchema: (mcpArgs) => {
    const args = toAgentTarget(mcpArgs)
    return runtime.runPromise(
      Effect.andThen(
        captureTarget('mcp_schema_searched', resolveResource(args)),
        agentDatabase.searchSchema(args)
      )
    )
  },
  tables: (args) =>
    runtime.runPromise(
      agentDatabase.tables(toAgentTarget(args)).pipe(
        Effect.map(({ connection, schemas }) => {
          posthog.capture('mcp_tables_listed', {
            connection_type: connection.type,
            filtered: !!args.schema,
          })
          return { schemas }
        })
      )
    ),
}
