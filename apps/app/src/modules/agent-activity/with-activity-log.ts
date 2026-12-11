import type { ChatTools } from '@tamery/ai/tools'
import type {
  AgentCallArgs,
  AgentCallInput,
} from '@tamery/shared/ai/agent-activity'
import {
  logAgentCall,
  refusedAgentCall,
} from '@tamery/shared/ai/agent-activity'
import type { McpTool } from '@tamery/shared/ai/mcp'
import { Effect } from 'effect'

import { getCollections } from '~/core/collections'

const LOGGED_TOOLS = {
  ask_user: null,
  column_values: 'column_values',
  combine: null,
  create_share: null,
  delete_file: null,
  describe_table: 'describe_table',
  edit_file: null,
  execute: 'execute',
  explain: 'explain',
  export_result: null,
  list_connections: 'list_connections',
  list_files: null,
  list_tables: 'list_tables',
  message_chat: null,
  open_query: null,
  open_table: null,
  query: 'query',
  read_chat: null,
  read_file: null,
  run_command: null,
  search_chats: null,
  search_files: null,
  search_saved_queries: 'search_saved_queries',
  search_schema: 'search_schema',
  spawn_agent: null,
  update_memory: null,
  web_search: null,
} as const satisfies Record<keyof ChatTools, McpTool | null>

const connectionOf = (connectionId: string) =>
  Effect.sync(() => {
    const connection =
      getCollections().connectionsCollection.get(connectionId) ?? null
    return {
      id: connectionId,
      label: connection?.label ?? null,
      name: connection?.name ?? null,
      type: connection?.type ?? null,
    }
  })

const record = (call: AgentCallInput) =>
  Effect.tryPromise(
    async () => await globalThis.window?.electron?.agentActivity.record(call)
  )

export const withActivityLog = <A, E, R>(
  chatTool: keyof ChatTools,
  args: AgentCallArgs,
  run: Effect.Effect<A, E, R>
) => {
  const tool = LOGGED_TOOLS[chatTool]
  return tool && globalThis.window?.electron
    ? logAgentCall(run, { args, connection: connectionOf, record, tool })
    : run
}

export const recordRefusal = (
  chatTool: keyof ChatTools,
  args: AgentCallArgs,
  error: string
) => {
  const tool = LOGGED_TOOLS[chatTool]
  if (!tool || !globalThis.window?.electron) {
    return Effect.void
  }
  return Effect.andThen(
    args.connectionId ? connectionOf(args.connectionId) : Effect.succeed(null),
    (connection) => record(refusedAgentCall({ args, connection, error, tool }))
  ).pipe(Effect.ignore)
}
