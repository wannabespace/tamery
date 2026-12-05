import { Cause, Clock, Effect, Exit, Schema } from 'effect'

import { ConnectionType } from '../enums/connection-type'
import { toError } from '../utils'
import { MCP_TOOLS } from './mcp'
import type { McpTool } from './mcp'

export const TAMERY_AI_AGENT = 'Tamery AI'

export const AGENT_CALL_LIMIT = 500

const STATEMENT_CHARS = 16_000
const ERROR_CHARS = 2000
const NAME_CHARS = 200

const Text = Schema.NullOr(Schema.String)

export const AgentCallInputSchema = Schema.Struct({
  connection: Schema.NullOr(
    Schema.Struct({
      id: Schema.String,
      label: Text,
      name: Text,
      type: Schema.NullOr(Schema.Enum(ConnectionType)),
    })
  ),
  /** WARN(security): Never a connection string. */
  detail: Text,
  durationMs: Schema.NullOr(
    Schema.Number.check(Schema.isFinite(), Schema.isGreaterThanOrEqualTo(0))
  ),
  error: Text,
  resource: Text,
  /** WARN(security): A count only: rows an agent read are never stored. */
  rows: Schema.NullOr(
    Schema.Struct({
      count: Schema.Number.check(
        Schema.isFinite(),
        Schema.isGreaterThanOrEqualTo(0)
      ),
      more: Schema.Boolean,
    })
  ),
  statement: Text,
  tool: Schema.Literals(MCP_TOOLS),
})

export type AgentCallInput = typeof AgentCallInputSchema.Type

export const AgentCallSchema = Schema.Struct({
  ...AgentCallInputSchema.fields,
  agent: Schema.String,
  at: Schema.Number,
  id: Schema.String,
  source: Schema.Literals(['chat', 'mcp']),
})

export type AgentCall = typeof AgentCallSchema.Type

const clip = (text: string | null, chars: number) =>
  text !== null && text.length > chars ? `${text.slice(0, chars)}…` : text

export const clipAgentCall = ({
  connection,
  detail,
  error,
  resource,
  statement,
  ...call
}: AgentCallInput): AgentCallInput => ({
  ...call,
  connection: connection && {
    ...connection,
    id: clip(connection.id, NAME_CHARS) ?? '',
    label: clip(connection.label, NAME_CHARS),
    name: clip(connection.name, NAME_CHARS),
  },
  detail: clip(detail, NAME_CHARS),
  error: clip(error, ERROR_CHARS),
  resource: clip(resource, NAME_CHARS),
  statement: clip(statement, STATEMENT_CHARS),
})

export type AgentCallArgs = Record<string, unknown> &
  Partial<
    Record<
      | 'column'
      | 'connectionId'
      | 'query'
      | 'resource'
      | 'schema'
      | 'statement'
      | 'table',
      string | null
    >
  >

export const describeAgentCall = ({
  column,
  connectionId,
  query: searchTerm,
  resource,
  schema,
  statement,
  table,
}: AgentCallArgs) => ({
  connectionId: connectionId ?? null,
  detail:
    [schema, table, column].filter(Boolean).join('.') || (searchTerm ?? null),
  resource: resource ?? null,
  statement: statement ?? null,
})

const isResultSets = Schema.is(
  Schema.Array(
    Schema.Struct({
      affectedRows: Schema.NullOr(Schema.Number),
      columns: Schema.Array(Schema.Unknown),
      rows: Schema.Array(Schema.Unknown),
      truncated: Schema.Boolean,
    })
  )
)

const sumRows = (sets: { count: number; more: boolean }[]) =>
  sets.length === 0
    ? null
    : {
        count: sets.reduce((total, set) => total + set.count, 0),
        more: sets.some((set) => set.more),
      }

export const countRows = (tool: McpTool, output: unknown) => {
  if ((tool !== 'query' && tool !== 'execute') || !isResultSets(output)) {
    return null
  }
  const read = output.flatMap((set) =>
    set.affectedRows === null && set.columns.length > 0
      ? [{ count: set.rows.length, more: set.truncated }]
      : []
  )
  if (tool === 'query') {
    return sumRows(read)
  }
  const changed = output.flatMap((set) =>
    set.affectedRows === null ? [] : [{ count: set.affectedRows, more: false }]
  )
  return sumRows(changed.length > 0 ? changed : read)
}

export type AgentCallConnection = NonNullable<AgentCallInput['connection']>

export const refusedAgentCall = ({
  args,
  connection,
  error,
  tool,
}: {
  args: AgentCallArgs
  connection: AgentCallConnection | null
  error: string
  tool: McpTool
}): AgentCallInput => {
  const { connectionId: _connectionId, ...described } = describeAgentCall(args)
  return {
    ...described,
    connection,
    durationMs: null,
    error,
    rows: null,
    tool,
  }
}

export const logAgentCall = <A, E, R>(
  run: Effect.Effect<A, E, R>,
  {
    args,
    connection,
    ranFor,
    record,
    tool,
  }: {
    args: AgentCallArgs
    connection: (connectionId: string) => Effect.Effect<AgentCallConnection>
    ranFor?: (value: A) => { durationMs: number; output: unknown }
    record: (call: AgentCallInput) => Effect.Effect<unknown, unknown>
    tool: McpTool
  }
) =>
  Effect.gen(function* logged() {
    const { connectionId, ...described } = describeAgentCall(args)
    const snapshot = connectionId ? yield* connection(connectionId) : null
    const startedAt = yield* Clock.currentTimeMillis
    return yield* run.pipe(
      Effect.onExit((exit) =>
        Effect.gen(function* recorded() {
          const endedAt = yield* Clock.currentTimeMillis
          const ran = Exit.isSuccess(exit) ? ranFor?.(exit.value) : undefined
          yield* record({
            ...described,
            connection: snapshot,
            durationMs: Exit.isSuccess(exit)
              ? (ran?.durationMs ?? endedAt - startedAt)
              : null,
            error: Exit.isFailure(exit) ? failureText(exit.cause) : null,
            rows: Exit.isSuccess(exit)
              ? countRows(tool, ran ? ran.output : exit.value)
              : null,
            tool,
          })
        }).pipe(Effect.ignore)
      )
    )
  })

const failureText = (cause: Cause.Cause<unknown>) => {
  if (Cause.hasInterruptsOnly(cause)) {
    return 'Stopped before it finished.'
  }
  return toError(Cause.squash(cause)).message
}
