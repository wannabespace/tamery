import { PlusSignIcon } from '@hugeicons/core-free-icons'
import { IconButton } from '@tamery/ui/components/custom/icon-button'
import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import type { McpServer } from '~/core/user/mcp-servers'
import {
  localMcpServersQueryOptions,
  localMcpToolsQueryOptions,
  mcpServersQueryOptions,
} from '~/core/user/mcp-servers'
import { useIsSignedIn } from '~/lib/auth'
import { posthog } from '~/lib/posthog'

import { AddMcpServerDialog } from './add-mcp-server-dialog'
import { McpServerRemoveDialog } from './mcp-server-remove-dialog'
import { McpServerRow } from './mcp-server-row'

const SIGN_IN_POLL_MS = 2000

export const McpServersSettings = () => {
  const isSignedIn = useIsSignedIn()
  const [isAdding, setIsAdding] = useState(false)
  const [removing, setRemoving] = useState<McpServer | null>(null)
  const [signingIn, setSigningIn] = useState<string | null>(null)
  const { data: remote = [], isLoading } = useQuery({
    ...mcpServersQueryOptions,
    enabled: isSignedIn,
    refetchInterval: (query) =>
      query.state.data?.some(
        ({ id, status }) => id === signingIn && status === 'sign-in'
      )
        ? SIGN_IN_POLL_MS
        : false,
  })
  const { data: local = [] } = useQuery({
    ...localMcpServersQueryOptions,
    enabled: !!window.electron,
  })
  const { data: localTools = [] } = useQuery({
    ...localMcpToolsQueryOptions,
    enabled: !!window.electron && local.length > 0,
  })

  if (isLoading) {
    return null
  }

  const servers: McpServer[] = [
    ...remote.map((server) => ({ ...server, local: false as const })),
    ...local.map((server) => ({ ...server, local: true as const })),
  ]

  // WARN(security): The server's metadata picks this URL: open only HTTPS, and never give the page a handle back to Tamery.
  const signIn = (id: string, authorizationUrl: string) => {
    if (URL.parse(authorizationUrl)?.protocol !== 'https:') {
      return
    }
    posthog.capture('mcp_server_sign_in_opened')
    setSigningIn(id)
    window.open(authorizationUrl, '_blank', 'noopener,noreferrer')
  }

  return (
    <SettingsGroup
      title="MCP servers"
      action={
        <IconButton
          icon={PlusSignIcon}
          label="Add MCP server"
          size="icon-xs"
          variant="ghost-muted"
          onClick={() => setIsAdding(true)}
        />
      }
    >
      {servers.length === 0 ? (
        <SettingsRow
          title="No MCP servers yet"
          description="Add Jira, Paper or another app's server: the chat uses its tools after you press Run."
        />
      ) : (
        servers.map((server) => {
          const listed = localTools.find(
            ({ serverId }) => serverId === server.id
          )
          return (
            <McpServerRow
              key={server.id}
              server={server}
              localToolCount={listed && (listed.tools?.length ?? null)}
              onRemove={() => setRemoving(server)}
              onSignIn={(url) => signIn(server.id, url)}
            />
          )
        })
      )}
      <AddMcpServerDialog
        open={isAdding}
        onOpenChange={setIsAdding}
        onAdded={(id, authorizationUrl) => {
          setIsAdding(false)
          if (authorizationUrl) {
            signIn(id, authorizationUrl)
          }
        }}
      />
      <McpServerRemoveDialog
        server={removing}
        onClose={() => setRemoving(null)}
      />
    </SettingsGroup>
  )
}
