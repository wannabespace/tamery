import { Alert, AlertDescription } from '@tamery/ui/components/alert'
import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'
import { Switch } from '@tamery/ui/components/switch'
import { isMac } from '@tamery/ui/lib/os'

import { Activity } from './activity'
import { ClientSetup } from './client-setup'
import { ConnectedClients } from './connected-clients'
import { ConnectionAccess } from './connection-access'
import { ServerDetails } from './server-details'
import { useMcpServer } from './use-mcp-server'
import { WeeklyQuota } from './weekly-quota'

export const McpSettings = () => {
  const { setEnabled, status } = useMcpServer()

  if (!status) {
    return null
  }

  return (
    <>
      <SettingsGroup>
        <SettingsRow
          htmlFor="mcp-enabled"
          title="Run MCP server"
          description={`Lets AI agents and editors list your connections and query them. Agents read freely and ask you before each write; change that per connection.${isMac ? '' : ' While it is on, closing the last window keeps Tamery running in the tray with the server, This computer, agents and database connections still open: quit it from the tray icon.'}`}
        >
          <Switch
            id="mcp-enabled"
            size="sm"
            checked={status.state !== 'off'}
            onCheckedChange={(enabled) => setEnabled(enabled)}
          />
        </SettingsRow>
      </SettingsGroup>
      {status.state === 'failed' && (
        <Alert variant="destructive">
          <AlertDescription className="wrap-break-word">
            {status.error}
          </AlertDescription>
        </Alert>
      )}
      {status.state === 'running' && (
        <>
          <WeeklyQuota />
          <ServerDetails token={status.token} url={status.url} />
          <ConnectedClients />
          <ConnectionAccess />
          <ClientSetup server={status} />
        </>
      )}
      <Activity />
    </>
  )
}
