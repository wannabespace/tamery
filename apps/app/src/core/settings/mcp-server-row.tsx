import { Delete02Icon } from '@hugeicons/core-free-icons'
import { Button } from '@tamery/ui/components/button'
import { IconButton } from '@tamery/ui/components/custom/icon-button'
import { SettingsRow } from '@tamery/ui/components/custom/settings-group'
import { Switch } from '@tamery/ui/components/switch'
import { useMutation } from '@tanstack/react-query'

import type { McpServer } from '~/core/user/mcp-servers'
import { refreshMcpServers } from '~/core/user/mcp-servers'
import { orpc } from '~/lib/orpc'
import { plural } from '~/utils/plural'

const getDescription = (
  server: McpServer,
  localToolCount: number | null | undefined
) => {
  if (server.local) {
    if (localToolCount === undefined) {
      return 'On this computer'
    }
    return localToolCount === null
      ? 'Not running on this computer'
      : `On this computer · ${plural(localToolCount, 'tool')}`
  }
  const host = URL.parse(server.url)?.host ?? server.url
  switch (server.status) {
    case 'ready': {
      return `${host} · ${plural(server.tools.length, 'tool')}`
    }
    case 'sign-in': {
      return `${host} · Sign in to use it`
    }
    default: {
      return `${host} · Tamery can't reach it`
    }
  }
}

export const McpServerRow = ({
  localToolCount,
  onRemove,
  onSignIn,
  server,
}: {
  localToolCount: number | null | undefined
  onRemove: () => void
  onSignIn: (authorizationUrl: string) => void
  server: McpServer
}) => {
  const toggle = useMutation({
    meta: { event: 'mcp_server_toggled' },
    mutationFn: async (enabled: boolean) => {
      await (server.local
        ? window.electron?.mcpServers.setEnabled({ enabled, id: server.id })
        : orpc.account.mcpServers.setEnabled.call({ enabled, id: server.id }))
    },
    onSuccess: refreshMcpServers,
  })
  const connect = useMutation({
    ...orpc.account.mcpServers.connect.mutationOptions(),
    meta: { event: 'mcp_server_reconnected' },
    onSuccess: async (result) => {
      await refreshMcpServers()
      if (result?.authorizationUrl) {
        onSignIn(result.authorizationUrl)
      }
    },
  })

  return (
    <SettingsRow
      title={<span data-mask>{server.name}</span>}
      description={
        <span data-mask>{getDescription(server, localToolCount)}</span>
      }
    >
      {!server.local && server.status !== 'ready' && (
        <Button
          size="sm"
          variant="outline"
          disabled={connect.isPending}
          onClick={() => connect.mutate({ id: server.id })}
        >
          {server.status === 'sign-in' ? 'Sign in' : 'Try again'}
        </Button>
      )}
      <Switch
        size="sm"
        aria-label={`Use ${server.name}`}
        checked={toggle.isPending ? toggle.variables : server.enabled}
        onCheckedChange={(enabled) => toggle.mutate(enabled)}
      />
      <IconButton
        icon={Delete02Icon}
        label="Remove"
        size="icon-xs"
        variant="ghost-muted"
        onClick={onRemove}
      />
    </SettingsRow>
  )
}
