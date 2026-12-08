import { RemoveDialog } from '@tamery/ui/components/custom/remove-dialog'
import { useMutation } from '@tanstack/react-query'

import { rpc } from '~/core/api/rpc'
import type { McpServer } from '~/core/user/mcp-servers'
import { refreshMcpServers } from '~/core/user/mcp-servers'

const removeServer = async (server: McpServer) => {
  await (server.local
    ? window.electron?.mcpServers.remove(server.id)
    : rpc.RemoveMcpServer.call({ id: server.id }))
}

export const McpServerRemoveDialog = ({
  onClose,
  server,
}: {
  onClose: () => void
  server: McpServer | null
}) => {
  const remove = useMutation({
    meta: { event: 'mcp_server_removed' },
    mutationFn: removeServer,
    mutationKey: rpc.RemoveMcpServer.key(),
    onSuccess: refreshMcpServers,
  })

  return (
    <RemoveDialog
      open={!!server}
      title="Remove MCP server"
      description={
        <>
          The chat stops using{' '}
          <span data-mask className="font-semibold">
            {server?.name}
          </span>
          {server?.local
            ? ' on this computer.'
            : ', and Tamery forgets its headers and sign-in.'}{' '}
          This cannot be undone.
        </>
      }
      onClose={onClose}
      onRemove={() => server && remove.mutate(server)}
    />
  )
}
