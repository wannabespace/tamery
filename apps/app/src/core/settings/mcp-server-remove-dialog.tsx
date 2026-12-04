import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@tamery/ui/components/alert-dialog'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'

import type { McpServer } from '~/core/user/mcp-servers'
import { refreshMcpServers } from '~/core/user/mcp-servers'
import { rpc } from '~/lib/rpc'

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
  const [shown, setShown] = useState(server)
  if (server && server !== shown) {
    setShown(server)
  }
  const remove = useMutation({
    meta: { event: 'mcp_server_removed' },
    mutationFn: removeServer,
    mutationKey: rpc.RemoveMcpServer.key(),
    onSuccess: refreshMcpServers,
  })

  return (
    <AlertDialog
      open={!!server}
      onOpenChange={(open) => !open && onClose()}
      onOpenChangeComplete={(open) => !open && setShown(null)}
    >
      {shown && (
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove MCP server</AlertDialogTitle>
            <AlertDialogDescription>
              The chat stops using{' '}
              <span data-mask className="font-semibold">
                {shown.name}
              </span>
              {shown.local
                ? ' on this computer.'
                : ', and Tamery forgets its headers and sign-in.'}{' '}
              This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel variant="outline">Cancel</AlertDialogCancel>
            <AlertDialogCancel
              variant="destructive"
              onClick={() => remove.mutate(shown)}
            >
              Remove
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      )}
    </AlertDialog>
  )
}
