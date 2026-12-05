import type { AgentCall } from '@tamery/shared/ai/agent-activity'
import type { McpTool } from '@tamery/shared/ai/mcp'
import { ConnectionIcon } from '@tamery/ui/components/icons/connection-icon'

import { clientLabel } from '~/modules/mcp/clients'

const TOOL_ACTIONS: Record<McpTool, { done: string; tried: string }> = {
  column_values: {
    done: 'read column values',
    tried: 'tried to read column values',
  },
  describe_table: {
    done: 'described a table',
    tried: 'tried to describe a table',
  },
  execute: { done: 'ran a change', tried: 'tried to run a change' },
  explain: { done: 'read a query plan', tried: 'tried to read a query plan' },
  list_connections: {
    done: 'listed connections',
    tried: 'tried to list connections',
  },
  list_tables: { done: 'listed tables', tried: 'tried to list tables' },
  query: { done: 'ran a query', tried: 'tried to run a query' },
  search_saved_queries: {
    done: 'searched saved queries',
    tried: 'tried to search saved queries',
  },
  search_schema: {
    done: 'searched the schema',
    tried: 'tried to search the schema',
  },
}

export const agentLabel = ({
  agent,
  source,
}: Pick<AgentCall, 'agent' | 'source'>) =>
  source === 'chat' ? agent : clientLabel(agent)

export const connectionLabel = (connection: AgentCall['connection']) =>
  connection
    ? [connection.name ?? 'Unknown connection', connection.label]
        .filter(Boolean)
        .join(' · ')
    : null

export const CallTitle = ({ call }: { call: AgentCall }) => {
  const { connection } = call
  const action = TOOL_ACTIONS[call.tool]
  return (
    <>
      {agentLabel(call)}
      <span className="text-muted-foreground font-normal">
        {call.error ? action.tried : action.done}
      </span>
      {connection && (
        <>
          {connection.type && (
            <ConnectionIcon type={connection.type} className="size-4" />
          )}
          <span data-mask className="truncate">
            {[connection.name ?? 'Unknown connection', call.resource]
              .filter(Boolean)
              .join(' / ')}
          </span>
          {connection.label && (
            <span data-mask className="text-muted-foreground font-normal">
              {connection.label}
            </span>
          )}
        </>
      )}
    </>
  )
}
