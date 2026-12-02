import { Delete02Icon } from '@hugeicons/core-free-icons'
import { Button } from '@tamery/ui/components/button'
import { IconButton } from '@tamery/ui/components/custom/icon-button'
import { SettingsRow } from '@tamery/ui/components/custom/settings-group'
import { Switch } from '@tamery/ui/components/switch'
import { useMutation } from '@tanstack/react-query'

import type { McpServer } from '~/core/user/mcp-servers'
import { mcpServersQueryOptions } from '~/core/user/mcp-servers'
import { orpc } from '~/lib/orpc'
import { queryClient } from '~/lib/query-client'
import { plural } from '~/utils/plural'

const refresh = () =>
  queryClient.invalidateQueries({ queryKey: mcpServersQueryOptions.queryKey })

const getDescription = (
  server: McpServer,
  localToolCount: number | null | undefined
) => {
  if (server.local) {
    if (!window.electron) {
      return 'On a computer: runs in the desktop app'
    }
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
  onSignIn,
  server,
}: {
  localToolCount: number | null | undefined
  onSignIn: (authorizationUrl: string) => void
  server: McpServer
}) => {
  const toggle = useMutation({
    ...orpc.account.mcpServers.setEnabled.mutationOptions(),
    meta: { event: 'mcp_server_toggled' },
    onSuccess: refresh,
  })
  const remove = useMutation({
    ...orpc.account.mcpServers.remove.mutationOptions(),
    meta: { event: 'mcp_server_removed' },
    onSuccess: refresh,
  })
  const connect = useMutation({
    ...orpc.account.mcpServers.connect.mutationOptions(),
    meta: { event: 'mcp_server_reconnected' },
    onSuccess: async (result) => {
      await refresh()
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
        checked={toggle.isPending ? toggle.variables.enabled : server.enabled}
        onCheckedChange={(enabled) => toggle.mutate({ enabled, id: server.id })}
      />
      <IconButton
        icon={Delete02Icon}
        label="Remove"
        size="icon-xs"
        variant="ghost-muted"
        disabled={remove.isPending}
        onClick={() => remove.mutate({ id: server.id })}
      />
    </SettingsRow>
  )
}
