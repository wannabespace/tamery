import { CopyIconButton } from '@tamery/ui/components/custom/copy-button'
import {
  SettingsGroup,
  SettingsRow,
} from '@tamery/ui/components/custom/settings-group'

import { posthog } from '~/core/analytics/posthog'

import type { McpEndpoint } from './clients'
import { maskedToken } from './clients'
import { RegenerateToken } from './regenerate-token'

export const ServerDetails = ({ token, url }: McpEndpoint) => (
  <SettingsGroup title="Server">
    <SettingsRow
      title="URL"
      description="Streamable HTTP, reachable only from this computer."
    >
      <code className="text-muted-foreground font-mono text-xs">{url}</code>
      <CopyIconButton
        label="Copy URL"
        text={url}
        onClick={() =>
          posthog.capture('mcp_server_value_copied', { value: 'url' })
        }
      />
    </SettingsRow>
    <SettingsRow
      title="Access token"
      description="Clients send it as a Bearer token in the Authorization header. Regenerate it if it leaks."
    >
      <code data-mask className="text-muted-foreground font-mono text-xs">
        {maskedToken(token)}
      </code>
      <CopyIconButton
        label="Copy token"
        text={token}
        onClick={() =>
          posthog.capture('mcp_server_value_copied', { value: 'token' })
        }
      />
      <RegenerateToken />
    </SettingsRow>
  </SettingsGroup>
)
