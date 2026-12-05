import type { McpAccess } from '@tamery/shared/ai/mcp'
import { DEFAULT_MCP_ACCESS } from '@tamery/shared/ai/mcp'
import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { ConnectionIcon } from '@tamery/ui/components/icons/connection-icon'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@tamery/ui/components/select'
import { useLiveQuery } from '@tanstack/react-db'
import { useMutation, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'

import { useCollections } from '~/core/collections'
import { queryClient } from '~/lib/query-client'

const ACCESS: { label: string; value: McpAccess }[] = [
  { label: 'Not shared', value: 'off' },
  { label: 'Read only', value: 'read' },
  { label: 'Ask before writing', value: 'ask' },
  { label: 'Read and write', value: 'write' },
]

const accessQueryKey = ['mcp', 'connection-access']

export const ConnectionAccess = () => {
  const { connectionsCollection } = useCollections()
  const { data: connections } = useLiveQuery({
    query: (q) =>
      q
        .from({ connection: connectionsCollection })
        .orderBy(({ connection }) => connection.name),
  })
  const { data: access } = useQuery({
    queryFn: () => window.electron?.mcp.connectionAccess(),
    queryKey: accessQueryKey,
  })
  const { mutate: setAccess } = useMutation({
    meta: { event: 'mcp_connection_access_changed' },
    mutationFn: async (args: { access: McpAccess; connectionId: string }) =>
      await window.electron?.mcp.setAccess(args),
    onError: (error) => toast.error(error.message),
    onSuccess: (next) => queryClient.setQueryData(accessQueryKey, next),
  })

  if (!access || connections.length === 0) {
    return null
  }

  return (
    <SettingsGroup title="Connection access">
      {connections.map((connection) => {
        const connectionAccess = access[connection.id] ?? DEFAULT_MCP_ACCESS

        return (
          <SettingsRow
            key={connection.id}
            title={
              <>
                <ConnectionIcon
                  type={connection.type}
                  provider={connection.provider}
                  className="size-4"
                />
                <span data-mask>{connection.name}</span>
                {connection.label && (
                  <span data-mask className="text-muted-foreground">
                    {connection.label}
                  </span>
                )}
              </>
            }
          >
            <Select
              items={ACCESS}
              value={connectionAccess}
              onValueChange={(value) => {
                if (value) {
                  setAccess({ access: value, connectionId: connection.id })
                }
              }}
            >
              <SelectTrigger
                size="sm"
                aria-label={`Agent access to ${connection.name}`}
                className="w-44"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent size="sm">
                {ACCESS.map(({ label, value }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingsRow>
        )
      })}
    </SettingsGroup>
  )
}
