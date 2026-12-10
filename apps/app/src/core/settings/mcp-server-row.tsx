import { Delete02Icon } from '@hugeicons/core-free-icons'
import { plural } from '@tamery/shared/utils'
import { Button } from '@tamery/ui/components/button'
import { IconButton } from '@tamery/ui/components/custom/icon-button'
import { SettingsRow } from '@tamery/ui/components/custom/settings-group'
import { Switch } from '@tamery/ui/components/switch'
import { useMutation } from '@tanstack/react-query'

import { posthog } from '~/core/analytics/posthog'
import { rpc } from '~/core/api/rpc'
import type { McpServer } from '~/core/user/mcp-servers'
import { refreshMcpServers } from '~/core/user/mcp-servers'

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
  switch (server.status) {
    case 'ready': {
      return `${server.host} · ${plural(server.tools.length, 'tool')}`
    }
    case 'sign-in': {
      return `${server.host} · Sign in to use it`
    }
    default: {
      return `${server.host} · Tamery can't reach it`
    }
  }
}

export const McpServerRow = ({
  localToolCount,
  onRemove,
  onSignInOffered,
  onSignInOpened,
  server,
  signInUrl,
}: {
  localToolCount: number | null | undefined
  onRemove: () => void
  onSignInOffered: (authorizationUrl: string | null) => void
  onSignInOpened: () => void
  server: McpServer
  signInUrl: string | null
}) => {
  const toggle = useMutation({
    meta: { event: 'mcp_server_toggled' },
    mutationFn: async (enabled: boolean) => {
      await (server.local
        ? window.electron?.mcpServers.setEnabled({ enabled, id: server.id })
        : rpc.SetMcpServerEnabled.call({ enabled, id: server.id }))
    },
    mutationKey: rpc.SetMcpServerEnabled.key(),
    onSuccess: refreshMcpServers,
  })
  const connect = useMutation({
    ...rpc.ConnectMcpServer.mutationOptions(),
    meta: { event: 'mcp_server_reconnected' },
    onSuccess: async (result) => {
      await refreshMcpServers()
      onSignInOffered(result?.authorizationUrl ?? null)
    },
  })

  return (
    <SettingsRow
      title={<span data-mask>{server.name}</span>}
      description={
        <span data-mask>{getDescription(server, localToolCount)}</span>
      }
    >
      {!server.local && server.status === 'sign-in' && signInUrl && (
        <Button
          size="sm"
          variant="outline"
          render={
            <a
              href={signInUrl}
              aria-label={`Open the sign-in page of ${server.name}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                posthog.capture('mcp_server_sign_in_opened')
                onSignInOpened()
              }}
            />
          }
        >
          Open sign-in page
        </Button>
      )}
      {!server.local && server.status !== 'ready' && !signInUrl && (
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
