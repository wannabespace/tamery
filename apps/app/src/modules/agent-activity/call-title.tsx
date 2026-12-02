import type { AgentCall, McpTool } from '@tamery/shared/mcp'
import { ConnectionIcon } from '@tamery/ui/components/icons/connection-icon'

import type { Connection } from '~/core/connection/sync'
import { clientLabel } from '~/modules/mcp/clients'

const TOOL_LABELS: Record<McpTool, string> = {
  column_values: 'read column values',
  describe_table: 'described a table',
  execute: 'ran a change',
  explain: 'read a query plan',
  list_connections: 'listed connections',
  list_tables: 'listed tables',
  query: 'ran a query',
  search_saved_queries: 'searched saved queries',
  search_schema: 'searched the schema',
}

export interface ActivityEntry {
  call: AgentCall
  connection: Connection | null
}

export const CallTitle = ({ call, connection }: ActivityEntry) => (
  <>
    {clientLabel(call.agent)}
    <span className="text-muted-foreground font-normal">
      {TOOL_LABELS[call.tool]}
    </span>
    {connection && (
      <>
        <ConnectionIcon
          type={connection.type}
          provider={connection.provider}
          className="size-4"
        />
        <span data-mask className="truncate">
          {call.resource
            ? `${connection.name} / ${call.resource}`
            : connection.name}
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
