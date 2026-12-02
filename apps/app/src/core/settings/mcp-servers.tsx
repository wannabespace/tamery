import { PlusSignIcon } from '@hugeicons/core-free-icons'
import { MAX_MCP_SERVERS } from '@tamery/shared/mcp-servers'
import { IconButton } from '@tamery/ui/components/custom/icon-button'
import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import {
  localMcpToolsQueryOptions,
  mcpServersQueryOptions,
} from '~/core/user/mcp-servers'
import { useIsSignedIn } from '~/lib/auth'
import { posthog } from '~/lib/posthog'

import { AddMcpServerDialog } from './add-mcp-server-dialog'
import { McpServerRow } from './mcp-server-row'

const SIGN_IN_POLL_MS = 2000

export const McpServersSettings = () => {
  const isSignedIn = useIsSignedIn()
  const [isAdding, setIsAdding] = useState(false)
  const [signingIn, setSigningIn] = useState<string | null>(null)
  const { data: servers = [], isLoading } = useQuery({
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
    ...localMcpToolsQueryOptions,
    enabled: !!window.electron && servers.some((server) => server.local),
  })

  if (isLoading) {
    return null
  }

  const signIn = (id: string, authorizationUrl: string) => {
    posthog.capture('mcp_server_sign_in_opened')
    setSigningIn(id)
    window.open(authorizationUrl, '_blank')
  }

  return (
    <SettingsGroup
      title="MCP servers"
      action={
        servers.length < MAX_MCP_SERVERS && (
          <IconButton
            icon={PlusSignIcon}
            label="Add MCP server"
            size="icon-xs"
            variant="ghost-muted"
            onClick={() => setIsAdding(true)}
          />
        )
      }
    >
      {servers.length === 0 ? (
        <SettingsRow
          title="No MCP servers yet"
          description="Add Jira, Paper or another app's server: the chat and your agents use its tools."
        />
      ) : (
        servers.map((server) => {
          const listed = local.find(({ serverId }) => serverId === server.id)
          return (
            <McpServerRow
              key={server.id}
              server={server}
              localToolCount={listed && (listed.tools?.length ?? null)}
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
    </SettingsGroup>
  )
}
